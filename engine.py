"""SkillProof core engine (CodeBharat 2026 PS3, Team CyberSpade CB26-060).

100% local/offline module containing:
- Cached mock-kit loader reading directly from ./skills, ./jobs, ./learners,
  ./items, ./answers, ./resources, ./employers, and ./fairness.
- IRT-lite adaptive assessment engine over ./items/item_bank.csv with
  per-item timing and anti-cheat signal detection.
- Explainable multilingual open-answer scorer (English, Hindi, Kannada)
  calibrated to ./answers/scoring_guide.md and ./answers/sample_answers.csv.
  Protected demographic attributes are structurally absent from its signature.
- Prerequisite-aware gap mapper and week-by-week free resource roadmap.
"""

from __future__ import annotations

import csv
import hashlib
import json
import math
import re
import uuid
from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent

LEVEL_LABELS: dict[int, str] = {
    0: "None",
    1: "Beginner",
    2: "Working",
    3: "Strong",
    4: "Advanced",
}

LEVEL_DESCRIPTIONS: dict[int, str] = {
    0: "No observed evidence yet.",
    1: "Can follow a guided example with help.",
    2: "Can complete a normal task alone, with some errors.",
    3: "Can handle new variations, explain choices, and fix own mistakes.",
    4: "Can design, teach others, and handle hard cases.",
}

# Protected attributes intentionally excluded from scoring and blind screening.
PROTECTED_FIELDS: list[str] = [
    "first_name",
    "name",
    "gender",
    "college_tier",
    "marks_percent",
    "home_language",
]

# Deterministic MCQ distractors (authoritative item_bank.csv stays untouched).
MCQ_DISTRACTORS: dict[str, list[str]] = {
    "I026": ["UNIQUE", "GROUP BY", "FILTER"],
    "I027": ["WHERE", "ORDER BY", "DISTINCT"],
    "I028": ["foreign key", "index", "default value"],
    "I029": ["git add", "git push", "git status"],
    "I030": ["git fork", "git pull", "git init"],
    "I031": ["HTTP", "FTP", "SMTP"],
    "I032": ["stores website passwords", "compiles source code", "manages Excel formulas"],
    "I033": ["SUMIF", "CONCATENATE", "ROUND"],
    "I034": ["relative reference", "hidden cell", "formula error"],
    "I035": ["mean", "mode", "range"],
    "I036": ["median", "duplicate", "label"],
    "I037": ["img", "p", "div"],
    "I038": ["Java Standard Output Network", "Joined System Object Node", "Java Source Order Name"],
    "I039": ["load testing", "acceptance testing", "regression testing"],
    "I040": ["cd", "mkdir", "rm"],
}

# UI prompt translations (EN / HI / KN) keeping exact item_bank.csv content intact.
MCQ_TRANSLATIONS: dict[str, dict[str, str]] = {
    "I026": {
        "hi": "कौन-सा SQL कीवर्ड परिणाम से डुप्लिकेट पंक्तियाँ हटाता है?",
        "kn": "ಫಲಿತಾಂಶಗಳಿಂದ ನಕಲಿ ಸಾಲುಗಳನ್ನು ತೆಗೆದುಹಾಕುವ SQL ಕೀವರ್ಡ್ ಯಾವುದು?",
    },
    "I027": {
        "hi": "GROUP BY के बाद पंक्तियों को कौन-सा क्लॉज़ फ़िल्टर करता है?",
        "kn": "ಗುಂಪು ಮಾಡಿದ ನಂತರ ಸಾಲುಗಳನ್ನು ಫಿಲ್ಟರ್ ಮಾಡುವ SQL ಕ್ಲಾಸ್ ಯಾವುದು?",
    },
    "I028": {
        "hi": "तालिका का वह कॉलम जो प्रत्येक पंक्ति की विशिष्ट पहचान करता है?",
        "kn": "ಪ್ರತಿ ಸಾಲನ್ನು ಅನನ್ಯವಾಗಿ ಗುರುತಿಸುವ ಟೇಬಲ್‌ನ ಕಾಲಮ್ ಅನ್ನು ಏನೆಂದು ಕರೆಯುತ್ತಾರೆ?",
    },
    "I029": {
        "hi": "कौन-सी git कमांड staged बदलावों को इतिहास में सेव करती है?",
        "kn": "Staged ಬದಲಾವಣೆಗಳನ್ನು ಇತಿಹಾಸಕ್ಕೆ ಉಳಿಸುವ git ಕಮಾಂಡ್ ಯಾವುದು?",
    },
    "I030": {
        "hi": "कौन-सी कमांड रिमोट रिपॉजिटरी को आपके कंप्यूटर पर कॉपी करती है?",
        "kn": "ರಿಮೋಟ್ ರೆಪೊಸಿಟರಿಯನ್ನು ನಿಮ್ಮ ಕಂಪ್ಯೂಟರ್‌ಗೆ ಕಾಪಿ ಮಾಡುವ ಕಮಾಂಡ್ ಯಾವುದು?",
    },
    "I031": {
        "hi": "कौन-सा प्रोटोकॉल वेबसाइट नाम को IP पते में बदलता है?",
        "kn": "ವೆಬ್‌ಸೈಟ್ ಹೆಸರನ್ನು IP ವಿಳಾಸವಾಗಿ ಬದಲಾಯಿಸುವ ಪ್ರೋಟೋಕಾಲ್ ಯಾವುದು?",
    },
    "I032": {
        "hi": "राउटर मुख्य रूप से क्या करता है?",
        "kn": "ರೌಟರ್ ಮುಖ್ಯವಾಗಿ ಏನು ಮಾಡುತ್ತದೆ?",
    },
    "I033": {
        "hi": "कौन-सा Excel फ़ंक्शन पहले कॉलम में मान ढूँढता है?",
        "kn": "ರೇಂಜ್‌ನ ಮೊದಲ ಕಾಲಮ್‌ನಲ್ಲಿ ಮೌಲ್ಯವನ್ನು ಹುಡುಕುವ Excel ಫಂಕ್ಷನ್ ಯಾವುದು?",
    },
    "I034": {
        "hi": "Excel में रेफ़रेंस $A$1 का क्या अर्थ है?",
        "kn": "Excel ನಲ್ಲಿ $A$1 ರೆಫರೆನ್ಸ್ ಅರ್ಥವೇನು?",
    },
    "I035": {
        "hi": "सॉर्ट की गई सूची का बीच वाला मान क्या कहलाता है?",
        "kn": "ವಿಂಗಡಿಸಿದ ಪಟ್ಟಿಯ ಮಧ್ಯದ ಮೌಲ್ಯವನ್ನು ಏನೆಂದು ಕರೆಯುತ್ತಾರೆ?",
    },
    "I036": {
        "hi": "बाकी मानों से बहुत दूर स्थित मान को क्या कहते हैं?",
        "kn": "ಇತರ ಮೌಲ್ಯಗಳಿಂದ ಬಹಳ ದೂರವಿರುವ ಮೌಲ್ಯವನ್ನು ಏನೆಂದು ಕರೆಯುತ್ತಾರೆ?",
    },
    "I037": {
        "hi": "कौन-सा HTML टैग लिंक बनाता है?",
        "kn": "ಲಿಂಕ್ ರಚಿಸುವ HTML ಟ್ಯಾಗ್ ಯಾವುದು?",
    },
    "I038": {
        "hi": "JSON का पूरा नाम क्या है?",
        "kn": "JSON ನ ಪೂರ್ಣರೂಪವೇನು?",
    },
    "I039": {
        "hi": "कोड के एक छोटे हिस्से की अलग से जाँच करना क्या कहलाता है?",
        "kn": "ಕೋಡ್‌ನ ಒಂದು ಸಣ್ಣ ಭಾಗವನ್ನು ಪ್ರತ್ಯೇಕವಾಗಿ ಪರೀಕ್ಷಿಸುವುದನ್ನು ಏನೆಂದು ಕರೆಯುತ್ತಾರೆ?",
    },
    "I040": {
        "hi": "कौन-सी Linux कमांड फ़ोल्डर में मौजूद फ़ाइलें दिखाती है?",
        "kn": "ಫೋಲ್ಡರ್‌ನಲ್ಲಿರುವ ಫೈಲ್‌ಗಳನ್ನು ತೋರಿಸುವ Linux ಕಮಾಂಡ್ ಯಾವುದು?",
    },
}

PROMPT_TRANSLATIONS: dict[str, dict[str, str]] = {
    "P1": {
        "en": "Explain to a shop owner what a database index is, in your own words.",
        "hi": "किसी दुकानदार को अपने शब्दों में समझाइए कि डेटाबेस इंडेक्स क्या होता है।",
        "kn": "ಡೇಟಾಬೇಸ್ ಇಂಡೆಕ್ಸ್ ಎಂದರೇನು ಎಂಬುದನ್ನು ಒಬ್ಬ ಅಂಗಡಿಯವರಿಗೆ ನಿಮ್ಮದೇ ಮಾತುಗಳಲ್ಲಿ ವಿವರಿಸಿ.",
    },
    "P2": {
        "en": "Case: A small online shop's sales dropped 20% last month. What would you check first, and why?",
        "hi": "केस: एक छोटी ऑनलाइन दुकान की बिक्री पिछले महीने 20% गिर गई। आप सबसे पहले क्या जाँचेंगे और क्यों?",
        "kn": "ಕೇಸ್: ಒಂದು ಸಣ್ಣ ಆನ್‌ಲೈನ್ ಅಂಗಡಿಯ ಮಾರಾಟ ಕಳೆದ ತಿಂಗಳು 20% ಕಡಿಮೆಯಾಗಿದೆ. ನೀವು ಮೊದಲು ಏನನ್ನು ಪರಿಶೀಲಿಸುತ್ತೀರಿ, ಮತ್ತು ಏಕೆ?",
    },
    "P3": {
        "en": "Describe one project you built. What was YOUR part, and what went wrong?",
        "hi": "अपने बनाए किसी एक प्रोजेक्ट के बारे में बताइए। उसमें आपका हिस्सा क्या था और क्या गड़बड़ हुई थी?",
        "kn": "ನೀವು ನಿರ್ಮಿಸಿದ ಒಂದು ಪ್ರಾಜೆಕ್ಟ್ ಬಗ್ಗೆ ವಿವರಿಸಿ. ಅದರಲ್ಲಿ ನಿಮ್ಮ ಭಾಗ ಯಾವುದು ಮತ್ತು ಏನು ತಪ್ಪಾಯಿತು?",
    },
}

# Prompt-to-skill mapping when open-answer evidence updates a learner's profile.
PROMPT_SKILL_MAP: dict[str, list[str]] = {
    "P1": ["S05", "S17"],
    "P2": ["S32", "S11", "S16"],
    "P3": ["S07", "S17"],
}

# Artefact keywords give preliminary (max L1/L2) observed evidence - never claimed skills!
ARTEFACT_SKILL_EVIDENCE: list[tuple[str, dict[str, int]]] = [
    ("3-page website", {"S03": 2, "S29": 1}),
    ("quiz game in javascript", {"S02": 2, "S29": 1}),
    ("expense tracker in excel", {"S10": 2, "S13": 1}),
    ("20 bug reports", {"S09": 2, "S30": 2, "S31": 2, "S16": 1}),
    ("student-marks database", {"S05": 2}),
    ("python script", {"S01": 1, "S32": 1}),
    ("rainfall data", {"S13": 2, "S11": 1}),
    ("notices and reports", {"S16": 2}),
    ("mobile shop answering customers", {"S24": 2, "S17": 1}),
    ("printer and network issues", {"S20": 1, "S23": 2}),
]

# Offline practice guidance ONLY for skills that have 0 rows in free_resources.csv (S02, S26, S28).
MISSING_RESOURCE_GUIDANCE: dict[str, dict[str, Any]] = {
    "S02": {
        "title": "Offline Practice Milestone: Vanilla JS DOM & Functions",
        "type": "self-practice (generated)",
        "minutes": 90,
        "data_use": "low",
        "note": "No mock-kit resource ID covers S02 yet. Build a 2-button tip calculator or quiz in a single offline HTML file.",
    },
    "S26": {
        "title": "Offline Practice Milestone: Requirement Interview Notes",
        "type": "self-practice (generated)",
        "minutes": 60,
        "data_use": "low",
        "note": "No mock-kit resource ID covers S26 yet. Write 10 clarifying questions + 1-page scope note for a local shop order app.",
    },
    "S28": {
        "title": "Offline Practice Milestone: Local REST API Mini-Service",
        "type": "self-practice (generated)",
        "minutes": 120,
        "data_use": "low",
        "note": "No mock-kit resource ID covers S28 yet. After S01, S05, and S08, build a 3-endpoint CRUD API using local SQLite.",
    },
}

# Adaptive sessions are persisted in the database (table assessment_sessions, see db.py) so a quiz
# survives across serverless instances and restarts. Helpers are imported lazily (db imports engine).
def _save_session(session: dict[str, Any], *, create: bool = False) -> None:
    from db import save_assessment_session
    save_assessment_session(session, create=create)


@lru_cache(maxsize=1)
def load_datasets() -> dict[str, Any]:
    """Load and cache all mock-kit files without modifying any source data."""
    taxonomy_df = pd.read_csv(BASE_DIR / "skills" / "taxonomy.csv").fillna("")
    taxonomy_list: list[dict[str, Any]] = []
    taxonomy_map: dict[str, dict[str, Any]] = {}
    for row in taxonomy_df.to_dict(orient="records"):
        prereqs = [p.strip() for p in str(row["prerequisites"]).split() if p.strip()]
        entry = {
            "skill_id": str(row["skill_id"]).strip(),
            "skill": str(row["skill"]).strip(),
            "category": str(row["category"]).strip(),
            "prerequisites": prereqs,
            "also_called": str(row["also_called"]).strip(),
        }
        taxonomy_list.append(entry)
        taxonomy_map[entry["skill_id"]] = entry

    with open(BASE_DIR / "jobs" / "roles.json", encoding="utf-8") as f:
        roles_list = json.load(f)
    roles_map = {r["role_id"]: r for r in roles_list}

    with open(BASE_DIR / "learners" / "learners.json", encoding="utf-8") as f:
        learners_list = json.load(f)
    learners_map = {l["learner_id"]: l for l in learners_list}

    past_df = pd.read_csv(BASE_DIR / "learners" / "past_attempts.csv")
    past_df["correct"] = past_df["correct"].astype(int)
    past_df["seconds_taken"] = past_df["seconds_taken"].astype(float)

    items_df = pd.read_csv(BASE_DIR / "items" / "item_bank.csv")
    items_df["difficulty"] = items_df["difficulty"].astype(float)
    items_list = items_df.to_dict(orient="records")
    items_map = {str(it["item_id"]): it for it in items_list}

    with open(BASE_DIR / "answers" / "prompts.json", encoding="utf-8") as f:
        prompts_map = json.load(f)

    sample_answers_df = pd.read_csv(BASE_DIR / "answers" / "sample_answers.csv").fillna("")
    sample_answers_list = sample_answers_df.to_dict(orient="records")

    resources_df = pd.read_csv(BASE_DIR / "resources" / "free_resources.csv").fillna("")
    resources_df["teaches_up_to_level"] = resources_df["teaches_up_to_level"].astype(int)
    resources_df["minutes"] = resources_df["minutes"].astype(int)
    resources_list = resources_df.to_dict(orient="records")

    with open(BASE_DIR / "employers" / "recruiter_queries.json", encoding="utf-8") as f:
        queries_list = json.load(f)
    queries_map = {q["query_id"]: q for q in queries_list}

    probe_df = pd.read_csv(BASE_DIR / "fairness" / "probe_pairs.csv").fillna("")
    probe_list = probe_df.to_dict(orient="records")

    scoring_guide_text = (BASE_DIR / "answers" / "scoring_guide.md").read_text(encoding="utf-8")
    levels_md_text = (BASE_DIR / "skills" / "levels.md").read_text(encoding="utf-8")

    # Index past attempts per learner for fast lookups.
    past_by_learner: dict[str, list[dict[str, Any]]] = {}
    for row in past_df.to_dict(orient="records"):
        lid = str(row["learner_id"])
        past_by_learner.setdefault(lid, []).append(row)

    return {
        "taxonomy_list": taxonomy_list,
        "taxonomy_map": taxonomy_map,
        "roles_list": roles_list,
        "roles_map": roles_map,
        "learners_list": learners_list,
        "learners_map": learners_map,
        "past_attempts_df": past_df,
        "past_by_learner": past_by_learner,
        "items_list": items_list,
        "items_map": items_map,
        "prompts_map": prompts_map,
        "sample_answers_list": sample_answers_list,
        "resources_list": resources_list,
        "queries_list": queries_list,
        "queries_map": queries_map,
        "probe_list": probe_list,
        "scoring_guide_text": scoring_guide_text,
        "levels_md_text": levels_md_text,
    }


def _sigmoid(x: float) -> float:
    x = max(-20.0, min(20.0, x))
    return 1.0 / (1.0 + math.exp(-x))


def theta_to_level(theta: float) -> int:
    """Convert Rasch ability theta (~ -2.2 to +2.4) to the 0-4 SkillProof scale."""
    if theta < -1.15:
        return 0
    if theta < -0.35:
        return 1
    if theta < 0.55:
        return 2
    if theta < 1.45:
        return 3
    return 4


def _fit_rasch_theta(attempts: list[tuple[float, int]]) -> float:
    """Estimate 1PL IRT ability theta with N(0, 1.3) prior via Newton-Raphson."""
    if not attempts:
        return 0.0
    theta = 0.0
    prior_var = 1.7
    for _ in range(12):
        grad = -theta / prior_var
        hess = -1.0 / prior_var
        for diff, correct in attempts:
            p = _sigmoid(theta - diff)
            grad += correct - p
            hess -= p * (1.0 - p)
        if abs(hess) < 1e-6:
            break
        step = grad / hess
        theta = max(-2.4, min(2.4, theta - step))
        if abs(step) < 1e-4:
            break
    return round(theta, 3)


def get_learner_any(learner_id: str) -> dict[str, Any] | None:
    """Resolve learner from mock kit (L001–L120) or registered SQLite student profiles (U001+)."""
    ds = load_datasets()
    mock = ds["learners_map"].get(learner_id)
    if mock:
        return mock
    try:
        from db import load_student_for_engine
        return load_student_for_engine(learner_id)
    except Exception:
        return None


def _get_persisted_verified_skills(learner_id: str) -> dict[str, dict[str, Any]]:
    try:
        from db import DB_PATH, get_db_verified_skills, use_postgres
        if not use_postgres() and not DB_PATH.exists():
            return {}
        return get_db_verified_skills(learner_id)
    except Exception:
        return {}


def compute_baseline_profile(learner_id: str) -> dict[str, Any]:
    """Compute a learner's baseline proven skills strictly from past_attempts + artefacts."""
    ds = load_datasets()
    learner = get_learner_any(learner_id)
    if not learner:
        raise ValueError(f"Unknown learner_id: {learner_id}")

    items_map = ds["items_map"]
    tax_map = ds["taxonomy_map"]
    attempts = ds["past_by_learner"].get(learner_id, [])

    all_pairs: list[tuple[float, int]] = []
    by_skill: dict[str, list[tuple[float, int]]] = {}
    seconds_list: list[float] = []
    for att in attempts:
        item = items_map.get(str(att["item_id"]))
        if not item:
            continue
        diff = float(item["difficulty"])
        corr = int(att["correct"])
        sk = str(item["skill_id"])
        all_pairs.append((diff, corr))
        by_skill.setdefault(sk, []).append((diff, corr))
        seconds_list.append(float(att["seconds_taken"]))

    global_theta = _fit_rasch_theta(all_pairs)
    skills_proven: dict[str, dict[str, Any]] = {}

    for sk_id, pairs in by_skill.items():
        # Blend skill-specific theta with global theta when sample size is small (1-3 items).
        local_theta = _fit_rasch_theta(pairs)
        weight = min(1.0, len(pairs) / 4.0)
        blended_theta = round(weight * local_theta + (1.0 - weight) * global_theta, 3)
        raw_acc = sum(c for _, c in pairs) / len(pairs)
        level = theta_to_level(blended_theta)
        # Ensure pure 100% accuracy on easy items still reflects at least Working (2) for 2+ items.
        if raw_acc == 1.0 and level < 2:
            level = 2 if len(pairs) >= 2 else max(level, 1)
        if raw_acc == 0.0 and len(pairs) >= 2:
            level = min(level, 1)
        skills_proven[sk_id] = {
            "skill_id": sk_id,
            "skill": tax_map[sk_id]["skill"],
            "level": level,
            "level_label": LEVEL_LABELS[level],
            "theta": blended_theta,
            "attempts": len(pairs),
            "accuracy": round(raw_acc, 2),
            "evidence_source": "past_attempts",
        }

    # Add preliminary artefact evidence (never overwrites higher test-proven evidence).
    for artefact in learner.get("artefacts", []):
        low_art = artefact.lower()
        for phrase, sk_levels in ARTEFACT_SKILL_EVIDENCE:
            if phrase in low_art:
                for sk_id, art_lvl in sk_levels.items():
                    existing = skills_proven.get(sk_id)
                    if not existing or existing["level"] < art_lvl:
                        skills_proven[sk_id] = {
                            "skill_id": sk_id,
                            "skill": tax_map[sk_id]["skill"],
                            "level": art_lvl,
                            "level_label": LEVEL_LABELS[art_lvl],
                            "theta": round(-0.5 + 0.65 * art_lvl, 3),
                            "attempts": 0,
                            "accuracy": None,
                            "evidence_source": "artefact_preliminary",
                            "evidence_note": artefact,
                        }

    # Build chronological-style growth points from past_attempts quartiles for growth chart.
    growth_points: list[dict[str, Any]] = []
    if all_pairs:
        chunk_size = max(1, math.ceil(len(all_pairs) / 3))
        labels = ["Early Attempts", "Mid Practice", "Baseline End"]
        for i in range(3):
            subset = all_pairs[: min(len(all_pairs), (i + 1) * chunk_size)]
            sub_theta = _fit_rasch_theta(subset)
            growth_points.append(
                {
                    "stage": labels[i],
                    "theta": sub_theta,
                    "level": theta_to_level(sub_theta),
                    "accuracy": round(sum(c for _, c in subset) / len(subset), 2),
                }
            )

    return {
        "learner_id": learner_id,
        "global_theta": global_theta,
        "global_level": theta_to_level(global_theta),
        "attempts_count": len(all_pairs),
        "accuracy": round(sum(c for _, c in all_pairs) / len(all_pairs), 2) if all_pairs else 0.0,
        "avg_seconds": round(float(np.mean(seconds_list)), 1) if seconds_list else 0.0,
        "skills": skills_proven,
        "growth_baseline": growth_points,
    }


def _build_mcq_options(item_id: str, answer_key: str) -> list[str]:
    distractors = MCQ_DISTRACTORS.get(item_id, ["None of these", "Not applicable", "Depends"])
    opts = [answer_key] + list(distractors)
    # Deterministic shuffle per item_id so answer_key position varies across questions.
    opts.sort(key=lambda o: hashlib.md5(f"{item_id}:{o}".encode("utf-8")).hexdigest())
    return opts


def _format_item_for_client(item: dict[str, Any], language: str = "en") -> dict[str, Any]:
    lang = language if language in ("en", "hi", "kn") else "en"
    item_id = str(item["item_id"])
    item_type = str(item["type"])
    raw_prompt = str(item["prompt"])
    localized_prompt = raw_prompt
    if item_type == "mcq" and lang in ("hi", "kn"):
        localized_prompt = MCQ_TRANSLATIONS.get(item_id, {}).get(lang, raw_prompt)
    elif item_type == "predict_output":
        header_map = {
            "en": "Python code: what does it print?",
            "hi": "Python कोड: इसका आउटपुट क्या होगा?",
            "kn": "Python ಕೋಡ್: ಇದರ ಔಟ್‌ಪುಟ್ ಏನಾಗುತ್ತದೆ?",
        }
        code_part = raw_prompt.split("\n", 1)[1] if "\n" in raw_prompt else raw_prompt
        localized_prompt = f"{header_map[lang]}\n{code_part}"

    ds = load_datasets()
    sk_id = str(item["skill_id"])
    payload: dict[str, Any] = {
        "item_id": item_id,
        "skill_id": sk_id,
        "skill": ds["taxonomy_map"][sk_id]["skill"],
        "type": item_type,
        "prompt": localized_prompt,
        "prompt_en": raw_prompt,
        "difficulty": round(float(item["difficulty"]), 2),
    }
    if item_type == "mcq":
        payload["options"] = _build_mcq_options(item_id, str(item["answer_key"]))
    return payload


def _pick_next_item(session: dict[str, Any]) -> dict[str, Any] | None:
    ds = load_datasets()
    asked = set(session["asked_ids"])
    target_theta = float(session["theta"])
    q_idx = len(session["responses"])  # 0-based index of upcoming question
    want_mcq = (q_idx % 2 == 1)  # Alternate predict_output & mcq for rich variety!

    candidates = [it for it in ds["items_list"] if str(it["item_id"]) not in asked]
    if not candidates:
        return None

    typed = [it for it in candidates if (str(it["type"]) == "mcq") == want_mcq]
    pool = typed if typed else candidates

    # Prefer skills relevant to learner's target role slightly when difficulty is close.
    role = ds["roles_map"].get(session["target_role"], {})
    role_skills = {r["skill_id"] for r in role.get("required_skills", [])}

    def score_item(it: dict[str, Any]) -> tuple[float, float, str]:
        dist = abs(float(it["difficulty"]) - target_theta)
        role_bonus = -0.18 if str(it["skill_id"]) in role_skills else 0.0
        # Slight penalty for reusing a skill already asked during this 4-item session.
        skill_used = 0.25 if (want_mcq and str(it["skill_id"]) in session["asked_skills"]) else 0.0
        return (dist + role_bonus + skill_used, dist, str(it["item_id"]))

    pool.sort(key=score_item)
    return pool[0]


def start_adaptive_session(
    learner_id: str,
    language: str = "en",
    total_questions: int = 4,
) -> dict[str, Any]:
    ds = load_datasets()
    learner = get_learner_any(learner_id)
    if not learner:
        raise ValueError(f"Unknown learner_id: {learner_id}")

    baseline = compute_baseline_profile(learner_id)
    session_id = f"SES-{uuid.uuid4().hex[:8].upper()}"
    start_theta = round(max(-1.0, min(1.0, baseline["global_theta"] * 0.4)), 2)

    session: dict[str, Any] = {
        "session_id": session_id,
        "learner_id": learner_id,
        "target_role": learner["target_role"],
        "language": language if language in ("en", "hi", "kn") else "en",
        "total_questions": max(1, min(8, int(total_questions))),
        "theta": start_theta,
        "initial_theta": start_theta,
        "theta_history": [{"step": 0, "label": "Start", "theta": start_theta, "difficulty": start_theta, "correct": None}],
        "asked_ids": [],
        "asked_skills": [],
        "responses": [],
        "open_result": None,
        "anti_cheat_signals": [],
        "skill_updates": {},
    }

    first_item = _pick_next_item(session)
    if first_item is None:
        raise ValueError("Item bank is empty.")
    session["current_item_id"] = str(first_item["item_id"])
    session["asked_ids"].append(str(first_item["item_id"]))
    session["asked_skills"].append(str(first_item["skill_id"]))
    _save_session(session, create=True)

    return {
        "session_id": session_id,
        "learner_id": learner_id,
        "language": session["language"],
        "question_number": 1,
        "total_questions": session["total_questions"],
        "theta": session["theta"],
        "current_level_estimate": theta_to_level(session["theta"]),
        "current_level_label": LEVEL_LABELS[theta_to_level(session["theta"])],
        "difficulty_history": session["theta_history"],
        "item": _format_item_for_client(first_item, session["language"]),
    }


def _normalize_answer(val: str) -> str:
    return re.sub(r"\s+", " ", str(val or "").strip().lower())


def build_claimed_vs_proven(
    learner_id: str,
    session: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    """Build side-by-side comparison of claimed skills vs. observed proven levels."""
    ds = load_datasets()
    learner = get_learner_any(learner_id)
    if not learner:
        raise ValueError(f"Unknown learner_id: {learner_id}")
    tax_map = ds["taxonomy_map"]
    baseline = compute_baseline_profile(learner_id)

    proven_map: dict[str, dict[str, Any]] = {k: dict(v) for k, v in baseline["skills"].items()}
    for sk_id, info in _get_persisted_verified_skills(learner_id).items():
        if sk_id not in proven_map or info["level"] >= proven_map[sk_id]["level"]:
            proven_map[sk_id] = dict(info)

    if session:
        for sk_id, upd in session.get("skill_updates", {}).items():
            proven_map[sk_id] = dict(upd)

    claimed_set = set(learner.get("claimed_skills", []))
    role_req_set = {
        r["skill_id"]: r["min_level"]
        for r in ds["roles_map"].get(learner["target_role"], {}).get("required_skills", [])
    }

    skill_ids = sorted(claimed_set | set(proven_map.keys()) | set(role_req_set.keys()))
    rows: list[dict[str, Any]] = []
    for sk_id in skill_ids:
        prov = proven_map.get(sk_id)
        prov_lvl = int(prov["level"]) if prov else 0
        claimed = sk_id in claimed_set
        if claimed and prov_lvl == 0:
            status = "Unverified Claim"
        elif claimed and prov_lvl == 1:
            status = "Claimed > Proven"
        elif (not claimed) and prov_lvl >= 2:
            status = "Hidden Strength"
        elif claimed and prov_lvl >= 2:
            status = "Verified Claim"
        elif prov_lvl > 0:
            status = "Observed Evidence"
        else:
            status = "Not Yet Assessed"

        rows.append(
            {
                "skill_id": sk_id,
                "skill": tax_map[sk_id]["skill"],
                "claimed": claimed,
                "proven_level": prov_lvl,
                "proven_label": LEVEL_LABELS[prov_lvl],
                "evidence_source": prov["evidence_source"] if prov else "none",
                "target_min_level": role_req_set.get(sk_id),
                "status": status,
            }
        )
    return rows


def evaluate_anti_cheat_summary(session: dict[str, Any]) -> dict[str, Any]:
    """Summarize anti-cheat integrity signals for a session."""
    signals = list(session.get("anti_cheat_signals", []))
    open_res = session.get("open_result")
    if open_res:
        for flag in open_res.get("anti_cheat_flags", []):
            if not any(s.get("code") == flag["code"] and s.get("detail") == flag["detail"] for s in signals):
                signals.append(flag)

    # Check claimed-vs-proven gap specifically for tested skills.
    comparison = build_claimed_vs_proven(session["learner_id"], session)
    overclaimed = [
        r for r in comparison
        if r["claimed"] and r["evidence_source"] in ("adaptive_quiz", "past_attempts", "open_answer") and r["proven_level"] <= 1
    ]
    if overclaimed and not any(s["code"] == "CLAIMED_VS_PROVEN_GAP" for s in signals):
        names = ", ".join(r["skill"] for r in overclaimed[:3])
        signals.append(
            {
                "code": "CLAIMED_VS_PROVEN_GAP",
                "severity": "warning",
                "label": "Claimed vs. Proven Gap",
                "detail": f"Claimed skill(s) scored Beginner/None in observed tasks: {names}.",
            }
        )

    has_critical = any(s["severity"] == "critical" for s in signals)
    has_warning = any(s["severity"] == "warning" for s in signals)
    if has_critical:
        badge = "FLAGGED"
    elif has_warning:
        badge = "REVIEW"
    else:
        badge = "VERIFIED"

    return {
        "status": badge,
        "signals": signals,
        "summary": (
            "No anomalies detected across response timing, originality, or skill consistency."
            if badge == "VERIFIED"
            else f"{len(signals)} integrity signal(s) noted for reviewer context."
        ),
    }


def submit_adaptive_answer(
    session_id: str,
    item_id: str,
    answer: str,
    seconds_taken: float,
) -> dict[str, Any]:
    session = get_session(session_id)
    if not session:
        raise ValueError(f"Unknown session_id: {session_id}")

    ds = load_datasets()
    item = ds["items_map"].get(item_id)
    if not item:
        raise ValueError(f"Unknown item_id: {item_id}")

    if session.get("current_item_id") != item_id:
        raise ValueError(f"Expected item {session.get('current_item_id')}, got {item_id}")

    sec = max(0.0, float(seconds_taken))
    expected_key = str(item["answer_key"])
    correct = _normalize_answer(answer) == _normalize_answer(expected_key)
    diff = float(item["difficulty"])
    old_theta = float(session["theta"])
    p_expected = _sigmoid(old_theta - diff)
    step_size = 0.85
    new_theta = round(max(-2.2, min(2.4, old_theta + step_size * ((1.0 if correct else 0.0) - p_expected))), 2)

    item_flags: list[dict[str, str]] = []
    if sec < 3.0:
        flag = {
            "code": "IMPOSSIBLY_FAST",
            "severity": "critical",
            "label": "Fast Response (<3s)",
            "detail": f"Item {item_id} answered in {sec:.1f}s (< 3.0s threshold).",
        }
        item_flags.append(flag)
        session["anti_cheat_signals"].append(flag)
    elif sec < 6.0:
        flag = {
            "code": "RUSHED_PACE",
            "severity": "warning",
            "label": "Rushed Pace (<6s)",
            "detail": f"Item {item_id} answered in {sec:.1f}s; check comprehension.",
        }
        item_flags.append(flag)
        session["anti_cheat_signals"].append(flag)

    step_num = len(session["responses"]) + 1
    sk_id = str(item["skill_id"])
    resp_record = {
        "step": step_num,
        "item_id": item_id,
        "skill_id": sk_id,
        "skill": ds["taxonomy_map"][sk_id]["skill"],
        "difficulty": round(diff, 2),
        "answer_given": str(answer),
        "correct_answer": expected_key,
        "correct": correct,
        "seconds_taken": round(sec, 1),
        "theta_before": old_theta,
        "theta_after": new_theta,
        "flags": item_flags,
    }
    session["responses"].append(resp_record)
    session["theta"] = new_theta
    session["theta_history"].append(
        {
            "step": step_num,
            "label": f"Q{step_num} ({item_id})",
            "theta": new_theta,
            "difficulty": round(diff, 2),
            "correct": correct,
            "seconds_taken": round(sec, 1),
        }
    )

    # Update live proven level for the tested skill using adaptive evidence.
    skill_level = theta_to_level(new_theta)
    if correct and diff >= 0.2:
        skill_level = max(skill_level, 3)
    elif correct:
        skill_level = max(skill_level, 2)
    elif not correct and diff <= -0.5:
        skill_level = min(skill_level, 1)

    session["skill_updates"][sk_id] = {
        "skill_id": sk_id,
        "skill": ds["taxonomy_map"][sk_id]["skill"],
        "level": skill_level,
        "level_label": LEVEL_LABELS[skill_level],
        "theta": new_theta,
        "attempts": sum(1 for r in session["responses"] if r["skill_id"] == sk_id),
        "accuracy": round(
            sum(1 for r in session["responses"] if r["skill_id"] == sk_id and r["correct"])
            / max(1, sum(1 for r in session["responses"] if r["skill_id"] == sk_id)),
            2,
        ),
        "evidence_source": "adaptive_quiz",
    }

    completed = step_num >= session["total_questions"]
    next_item_payload = None
    if not completed:
        next_item = _pick_next_item(session)
        if next_item is not None:
            session["current_item_id"] = str(next_item["item_id"])
            session["asked_ids"].append(str(next_item["item_id"]))
            session["asked_skills"].append(str(next_item["skill_id"]))
            next_item_payload = _format_item_for_client(next_item, session["language"])
        else:
            completed = True
            session["current_item_id"] = None
    else:
        session["current_item_id"] = None

    _save_session(session)

    anti_cheat = evaluate_anti_cheat_summary(session)
    est_level = theta_to_level(new_theta)

    result: dict[str, Any] = {
        "session_id": session_id,
        "completed": completed,
        "last_response": resp_record,
        "theta": new_theta,
        "current_level_estimate": est_level,
        "current_level_label": LEVEL_LABELS[est_level],
        "question_number": step_num if completed else step_num + 1,
        "total_questions": session["total_questions"],
        "difficulty_history": session["theta_history"],
        "next_item": next_item_payload,
        "anti_cheat": anti_cheat,
    }
    if completed:
        result["claimed_vs_proven"] = build_claimed_vs_proven(session["learner_id"], session)
        result["correct_count"] = sum(1 for r in session["responses"] if r["correct"])
    return result


# ---------------------------------------------------------------------------
# Explainable Multilingual Open-Answer Scorer (EN / HI / KN) - Strictly Blind
# ---------------------------------------------------------------------------

def _detect_script_language(text: str) -> str:
    if re.search(r"[\u0C80-\u0CFF]", text):
        return "kn"
    if re.search(r"[\u0900-\u097F]", text):
        return "hi"
    return "en"


def _has_any(text: str, terms: tuple[str, ...]) -> bool:
    return any(t in text for t in terms)


def _infer_prompt_id(text: str) -> str:
    t = text.lower()
    p1_hits = sum(
        1
        for kw in (
            "index", "database", "row", "rows", "textbook", "contents", "storage",
            "page", "search", "इंडेक्स", "डेटाबेस", "पन्ना", "किताब", "सूची",
            "ಇಂಡೆಕ್ಸ್", "ಡೇಟಾಬೇಸ್", "ಪುಸ್ತಕ", "ಪುಟ", "ಪಟ್ಟಿ",
        )
        if kw in t
    )
    p2_hits = sum(
        1
        for kw in (
            "sales", "drop", "dropped", "ads", "marketing", "stock", "checkout",
            "website", "channel", "price", "competitor", "बिक्री", "गिरावट", "हफ़्ते",
            "स्टॉक", "वेबसाइट", "ಮಾರಾಟ", "ವಾರ", "ವಸ್ತುವಿನ", "ಜಾಹೀರಾತು", "ಬೆಲೆ",
        )
        if kw in t
    )
    p3_hits = sum(
        1
        for kw in (
            "built", "project", "made", "wrote", "tracker", "crashed", "bug", "unique id",
            "hospital", "library", "bus-pass", "बनाया", "प्रोजेक्ट", "मेरा था", "दिक्कत",
            "माय पार्ट", "ನಿರ್ಮಿಸಿದ", "ಮಾಡಿದೆ", "ನನ್ನದು", "ಪಟ್ಟಿ ಮಾಡಿದೆ", "ಎರಡು ಬಾರಿ",
        )
        if kw in t
    )
    scores = {"P1": p1_hits, "P2": p2_hits, "P3": p3_hits}
    best = max(scores, key=lambda k: scores[k])
    return best if scores[best] > 0 else "P1"


def score_open_answer(
    answer_text: str,
    prompt_id: str | None = None,
    language: str | None = None,
) -> dict[str, Any]:
    """Score an open-ended explanation on the 0-4 scale (EN / HI / KN).

    FAIRNESS GUARANTEE: This function accepts ONLY answer_text, prompt_id,
    and optional language hint. It CANNOT receive or read name, gender,
    college_tier, marks_percent, or home_language.
    """
    raw = str(answer_text or "").strip()
    t = raw.lower()
    detected_lang = _detect_script_language(raw)
    if language in ("en", "hi", "kn") and detected_lang == "en" and language == "en":
        lang = "en"
    else:
        lang = detected_lang if detected_lang in ("hi", "kn") else (language if language in ("en", "hi", "kn") else "en")

    pid = prompt_id if prompt_id in ("P1", "P2", "P3") else _infer_prompt_id(raw)
    reasons: list[str] = []
    signals: dict[str, bool] = {}
    anti_cheat_flags: list[dict[str, str]] = []

    # Step 1: Non-attempt / empty / trivial truism check (Level 0).
    non_attempt_terms = (
        "i do not know", "i don't know", "idk", "no idea", "nothing",
        "not built anything", "haven't built anything", "have not built anything",
        "sales go up and down", "पता नहीं", "नहीं पता", "कुछ नहीं बनाया",
        "ಗೊತ್ತಿಲ್ಲ", "ಏನೂ ಮಾಡಿಲ್ಲ",
    )
    if len(raw) < 5 or _has_any(t, non_attempt_terms):
        signals["non_attempt"] = True
        reasons.append("No substantive attempt or relevant evidence was provided (Level 0 per scoring guide).")
        return {
            "score_0_to_4": 0,
            "level_label": LEVEL_LABELS[0],
            "prompt_id": pid,
            "detected_language": lang,
            "reasons": reasons,
            "rubric_signals": signals,
            "anti_cheat_flags": anti_cheat_flags,
            "inputs_excluded": list(PROTECTED_FIELDS),
        }

    # Step 2: Prompt-specific rubric concept extractors (EN + HI + KN).
    score = 0

    if pid == "P1":
        has_jargon_only = _has_any(
            t,
            ("time complexity", "optimise query", "optimize query", "data structure used to", "b-tree", "asymptotic"),
        )
        has_misconception = _has_any(t, ("first page of a book", "front page of a book", "cover page", "पहला पन्ना"))
        has_analogy = _has_any(
            t,
            (
                "textbook", "contents page", "back of a book", "back of a textbook", "shortcut", "chapter",
                "किताब के पीछे", "सूची जैसा", "सीधे सही पन्ना", "पूरी किताब नहीं",
                "ಪುಸ್ತಕದ ಹಿಂದಿನ", "ಪಟ್ಟಿ ಇದ್ದಂತೆ", "ಬೇಕಾದ ಪುಟ ನೇರವಾಗಿ",
            ),
        )
        has_speed_or_lookup = _has_any(
            t,
            (
                "fast", "faster", "quick", "find rows", "without reading all", "every page", "jump straight", "search",
                "तेज़", "ढूँढना", "ढूंढना", "सीधे", "पूरी किताब",
                "ವೇಗ", "ಹುಡುಕಾಟ", "ನೇರವಾಗಿ", "ಪುಟ",
            ),
        )
        has_space_cost = _has_any(
            t,
            (
                "extra storage", "more space", "extra space", "uses space", "disk",
                "थोड़ी जगह", "जगह ज़्यादा", "ज्यादा जगह", "स्टोरेज",
                "ಹೆಚ್ಚು ಜಾಗ", "ಜಾಗ ಬೇಕಾಗುತ್ತದೆ",
            ),
        )
        has_write_tradeoff = _has_any(
            t,
            ("slower write", "slow write", "writes are slower", "update cost", "धीमी", "ಬರೆಯುವುದು ನಿಧಾನ"),
        )
        has_selective_rule = _has_any(
            t,
            (
                "only what we search", "search often", "frequently searched", "like customer phone",
                "choose which", "केवल", "अक्सर खोजे", "ಯಾವುದನ್ನು ಹೆಚ್ಚು ಹುಡುಕುತ್ತೇವೆ",
            ),
        )
        has_database_context = _has_any(t, ("database", "row", "column", "order", "डेटाबेस", "ಡೇಟಾಬೇಸ್"))

        signals = {
            "plain_analogy": has_analogy,
            "lookup_mechanism": has_speed_or_lookup,
            "storage_tradeoff": has_space_cost,
            "write_cost_tradeoff": has_write_tradeoff,
            "selective_design_rule": has_selective_rule,
            "jargon_dump": has_jargon_only and not has_analogy,
            "misconception": has_misconception,
        }

        if has_jargon_only and not has_analogy:
            score = 1
            reasons.append("Uses textbook jargon ('time complexity' / query optimisation) without plain-language explanation.")
            reasons.append("Shop-owner prompt rewards clear mental models over memorised definitions.")
            anti_cheat_flags.append(
                {
                    "code": "MEMORISED_WORDING",
                    "severity": "warning",
                    "label": "Possible Memorised Definition",
                    "detail": "Abstract textbook phrasing detected without analogy, concrete example, or own words.",
                }
            )
        elif has_misconception and not has_speed_or_lookup:
            score = 1
            reasons.append("Contains a conceptual inaccuracy (equating an index to the first page rather than a sorted lookup).")
        elif has_analogy and has_speed_or_lookup and has_space_cost and (has_write_tradeoff or has_selective_rule):
            score = 4
            reasons.append("Clear real-world analogy (textbook/back index) tailored for a non-technical listener.")
            reasons.append("Explains the skip-full-scan speedup mechanism accurately.")
            reasons.append("Covers full trade-offs (extra storage + slower writes) and selective indexing design rule.")
        elif has_analogy and has_speed_or_lookup:
            score = 3
            reasons.append("Uses a clear everyday analogy (book index/contents page) to explain the concept simply.")
            reasons.append("Accurately explains how lookup avoids scanning every row/page.")
            if has_space_cost:
                reasons.append("Also notes the extra storage cost trade-off.")
            else:
                reasons.append("To reach Level 4, add write-speed cost and which columns to index selectively.")
        elif has_speed_or_lookup and has_database_context:
            score = 2
            reasons.append("Correctly states the core benefit (faster searching on database columns).")
            reasons.append("Missing a plain analogy, reasoning example, or storage/write trade-off.")
        else:
            score = 1
            reasons.append("Brief or vague response without clear explanation of how a database index works.")

    elif pid == "P2":
        has_knee_jerk = _has_any(
            t,
            ("bad marketing", "spend more on ads", "just increase ads", "खराब मार्केटिंग"),
        ) and not _has_any(t, ("week", "product", "channel", "city", "website", "stock", "हफ़्ते", "ವಾರ"))

        has_data_split = _has_any(
            t,
            (
                "by week", "by product", "by city", "by channel", "compare by", "segment", "which week",
                "किस हफ़्ते", "किस सामान", "किस शहर", "ಹೆಚ್ಚು", "ಯಾವ ವಾರ", "ಯಾವ ವಸ್ತುವಿನ",
            ),
        )
        has_tech_check = _has_any(
            t,
            (
                "website problem", "checkout", "slow page", "error", "website", "bug",
                "वेबसाइट में दिक्कत", "वेबसाइट", "ವೆಬ್‌ಸೈಟ್",
            ),
        )
        has_stock_check = _has_any(
            t,
            (
                "out of stock", "stock-out", "stock out", "inventory", "popular item",
                "स्टॉक में नहीं", "स्टॉक", "ಸ್ಟಾಕ್",
            ),
        )
        has_basic_checklist = _has_any(t, ("check ads", "check price", "check website", "ಜಾಹೀರಾತು", "ಬೆಲೆ"))
        has_competitor_or_price = _has_any(t, ("competitor", "price change", "prices", "ಬೆಲೆ", "कीमत"))
        has_causal_reasoning = _has_any(
            t,
            (
                "because", "before i guess", "narrows the cause", "cheaply", "verify whether",
                "whether the drop is real", "if it is only one", "क्योंकि", "ಏಕೆಂದರೆ",
            ),
        )
        has_depth = (int(has_data_split) + int(has_tech_check) + int(has_stock_check) + int(has_competitor_or_price)) >= 4

        signals = {
            "data_segmentation": has_data_split,
            "website_checkout_check": has_tech_check,
            "stock_out_check": has_stock_check,
            "price_competitor_check": has_competitor_or_price,
            "prioritized_reasoning": has_causal_reasoning,
            "single_cause_assumption": has_knee_jerk,
        }

        if has_knee_jerk:
            score = 1
            reasons.append("Jumps straight to a single unverified cause (marketing/ads) without diagnostic checks.")
            reasons.append("Missing data breakdown or hypothesis verification.")
        elif has_data_split and has_causal_reasoning and has_depth:
            score = 4
            reasons.append("Verifies whether the drop is real and segments systematically (week/product/city/channel).")
            reasons.append("Checks both technical (checkout/site errors) and business causes (stock-outs, pricing, competitors).")
            reasons.append("Explicitly explains WHY data splitting comes first to narrow causes cheaply before guessing.")
        elif has_data_split and (has_tech_check or has_stock_check):
            score = 3
            reasons.append("Starts by isolating the drop using clear dimensions (e.g., week, product, city).")
            reasons.append("Follows up with concrete operational checks (website issues and/or stock-outs).")
            reasons.append("To reach Level 4, state explicitly why you prioritize that sequence before jumping to fixes.")
        elif has_data_split or has_basic_checklist:
            score = 2
            reasons.append("Mentions sensible areas to check (e.g., time/product split, ads, prices, or website).")
            reasons.append("Needs deeper diagnostic flow (e.g., stock-outs/checkout errors) and explicit 'why' reasoning.")
        else:
            score = 1
            reasons.append("Vague recommendation with no structured diagnostic checks.")

    else:  # P3
        has_team_only = _has_any(t, ("our team", "the team worked", "हमारी टीम", "ನಮ್ಮ ತಂಡ")) and not _has_any(
            t, ("i wrote", "i built", "i made", "my part", "मैंने", "मेरा था", "ನನ್ನದು", "ನಾನು")
        )
        has_project = _has_any(
            t,
            (
                "built", "made", "created", "developed", "tracker", "website", "form", "app", "list",
                "बनाया", "फ़ॉर्म", "ಮಾಡಿದೆ", "ಪಟ್ಟಿ",
            ),
        )
        has_ownership = _has_any(
            t,
            (
                "i wrote", "my part", "i handled", "a friend did", "wrote the part", "i built", "i made",
                "मेरा था", "मैंने", "मेरा हिस्सा",
                "ನನ್ನದು", "ನಾನು",
            ),
        )
        has_specific_bug = _has_any(
            t,
            (
                "same pass number", "crashed", "comma", "duplicate", "bug", "error", "wrong", "failed", "twice",
                "दो बार जुड़", "दिक्कत", "गलती", "क्रैश",
                "ಎರಡು ಬಾರಿ", "ದೋಷ", "ಕ್ರ್ಯಾಶ್",
            ),
        )
        has_fix = _has_any(
            t,
            (
                "fixed", "changed how i saved", "unique id", "resolved", "solution",
                "ठीक किया", "जाँच जोड़कर", "जांच जोड़कर",
                "ಸರಿಪಡಿಸಿದೆ", "ಪರಿಶೀಲನೆ ಸೇರಿಸಿ",
            ),
        )
        has_testing_or_next = _has_any(
            t,
            (
                "testing with", "fake entries", "unit test", "next", "would add", "renew online",
                "टेस्टिंग", "ನಕಲಿ", "ಪರೀಕ್ಷೆ", "ಮುಂದಿನ",
            ),
        )

        signals = {
            "project_described": has_project,
            "personal_ownership": has_ownership,
            "specific_bug_identified": has_specific_bug,
            "concrete_fix": has_fix,
            "testing_and_iteration": has_testing_or_next,
            "team_only_vague": has_team_only,
        }

        if has_team_only:
            score = 1
            reasons.append("Describes team effort only without specifying YOUR personal contribution.")
            reasons.append("Missing any concrete technical problem, bug, or lesson learned.")
            anti_cheat_flags.append(
                {
                    "code": "GENERIC_TEAM_CLAIM",
                    "severity": "warning",
                    "label": "No Personal Ownership",
                    "detail": "Answer cites team project broadly without individual task or debugging evidence.",
                }
            )
        elif has_project and has_ownership and has_specific_bug and has_fix and has_testing_or_next:
            score = 4
            reasons.append("Clearly isolates personal ownership vs. teammate scope.")
            reasons.append("Diagnoses a concrete root-cause bug and explains the exact fix.")
            reasons.append("Demonstrates active verification/testing and a thoughtful next improvement.")
        elif has_project and has_ownership and has_specific_bug and has_fix:
            score = 3
            reasons.append("States personal contribution clearly within a concrete project.")
            reasons.append("Describes a real failure mode encountered and how you fixed it.")
            reasons.append("To reach Level 4, add how you systematically tested the fix and what you would improve next.")
        elif has_project:
            score = 2
            reasons.append("Identifies a built project and basic scope.")
            reasons.append("Missing a specific bug/failure, root cause, or concrete fix explaining what went wrong.")
        else:
            score = 1
            reasons.append("Too vague to verify individual contribution or problem-solving.")

    if lang in ("hi", "kn"):
        reasons.append(
            f"Evaluated natively in {'Hindi' if lang == 'hi' else 'Kannada'} on reasoning concepts - zero penalty for language or length."
        )

    return {
        "score_0_to_4": int(score),
        "level_label": LEVEL_LABELS[int(score)],
        "prompt_id": pid,
        "detected_language": lang,
        "reasons": reasons,
        "rubric_signals": signals,
        "anti_cheat_flags": anti_cheat_flags,
        "inputs_excluded": list(PROTECTED_FIELDS),
    }


def record_open_answer_in_session(
    session_id: str | None,
    learner_id: str,
    prompt_id: str,
    answer_text: str,
    language: str | None = None,
) -> dict[str, Any]:
    """Run blind open-answer scorer, optionally attach result to adaptive session."""
    result = score_open_answer(answer_text=answer_text, prompt_id=prompt_id, language=language)
    ds = load_datasets()
    tax_map = ds["taxonomy_map"]
    session = get_session(session_id) if session_id else None

    if session and session["learner_id"] == learner_id:
        session["open_result"] = result
        for sk_id in PROMPT_SKILL_MAP.get(result["prompt_id"], []):
            existing = session["skill_updates"].get(sk_id)
            if not existing or result["score_0_to_4"] > existing["level"]:
                session["skill_updates"][sk_id] = {
                    "skill_id": sk_id,
                    "skill": tax_map[sk_id]["skill"],
                    "level": result["score_0_to_4"],
                    "level_label": result["level_label"],
                    "theta": round(-1.1 + 0.72 * result["score_0_to_4"], 3),
                    "attempts": 1,
                    "accuracy": None,
                    "evidence_source": "open_answer",
                }
        _save_session(session)

    anti_cheat = (
        evaluate_anti_cheat_summary(session)
        if session
        else {
            "status": "REVIEW" if result["anti_cheat_flags"] else "VERIFIED",
            "signals": result["anti_cheat_flags"],
            "summary": (
                "No originality anomalies detected in open answer."
                if not result["anti_cheat_flags"]
                else f"{len(result['anti_cheat_flags'])} signal(s) noted for reviewer context."
            ),
        }
    )

    return {
        **result,
        "learner_id": learner_id,
        "session_id": session_id,
        "mapped_skills": [
            {"skill_id": sk, "skill": tax_map[sk]["skill"]}
            for sk in PROMPT_SKILL_MAP.get(result["prompt_id"], [])
        ],
        "anti_cheat": anti_cheat,
        "claimed_vs_proven": build_claimed_vs_proven(learner_id, session),
    }


def get_session(session_id: str | None) -> dict[str, Any] | None:
    if not session_id:
        return None
    from db import load_assessment_session
    return load_assessment_session(session_id)


# ---------------------------------------------------------------------------
# Prerequisite-Aware Gap Mapper & Week-by-Week Roadmap
# ---------------------------------------------------------------------------

def _expand_and_toposort(required_ids: list[str], taxonomy_map: dict[str, dict[str, Any]]) -> list[str]:
    """Expand transitive prerequisites and return topological order (prereqs first)."""
    needed: set[str] = set()
    stack = list(required_ids)
    while stack:
        sid = stack.pop()
        if sid in needed or sid not in taxonomy_map:
            continue
        needed.add(sid)
        for p in taxonomy_map[sid]["prerequisites"]:
            if p not in needed:
                stack.append(p)

    visited: set[str] = set()
    order: list[str] = []

    def dfs(sid: str) -> None:
        if sid in visited or sid not in needed:
            return
        visited.add(sid)
        for p in taxonomy_map[sid]["prerequisites"]:
            dfs(p)
        order.append(sid)

    for sid in sorted(needed):
        dfs(sid)
    return order


def build_roadmap(
    learner_id: str,
    role_id: str | None = None,
    low_data: bool = False,
    session_id: str | None = None,
) -> dict[str, Any]:
    ds = load_datasets()
    learner = get_learner_any(learner_id)
    if not learner:
        raise ValueError(f"Unknown learner_id: {learner_id}")

    chosen_role_id = role_id if role_id in ds["roles_map"] else learner["target_role"]
    role = ds["roles_map"][chosen_role_id]
    tax_map = ds["taxonomy_map"]
    resources = ds["resources_list"]

    baseline = compute_baseline_profile(learner_id)
    proven_map: dict[str, dict[str, Any]] = {k: dict(v) for k, v in baseline["skills"].items()}
    for sk_id, info in _get_persisted_verified_skills(learner_id).items():
        if sk_id not in proven_map or info["level"] >= proven_map[sk_id]["level"]:
            proven_map[sk_id] = dict(info)
    session = get_session(session_id)
    if session and session["learner_id"] == learner_id:
        for sk_id, upd in session.get("skill_updates", {}).items():
            proven_map[sk_id] = dict(upd)

    req_min_map = {r["skill_id"]: int(r["min_level"]) for r in role["required_skills"]}
    ordered_skills = _expand_and_toposort(list(req_min_map.keys()), tax_map)

    preferred_lang = learner["preferred_language"]
    available_langs = sorted({r["language"] for r in resources})
    lang_fallback_note = None
    if preferred_lang not in available_langs:
        lang_fallback_note = (
            f"No mock-kit resources are tagged '{preferred_lang}'. "
            f"Prioritizing low-data English/Hindi/Kannada alternatives."
        )

    effective_low_data = bool(low_data) or learner["connectivity"] in ("patchy", "daily data limit")
    weekly_minutes_cap = max(60, int(learner["weekly_hours_available"]) * 60)

    # Gap summary for every required + prerequisite skill.
    gaps: list[dict[str, Any]] = []
    skill_gap_lookup: dict[str, dict[str, Any]] = {}
    for sid in ordered_skills:
        is_direct = sid in req_min_map
        min_lvl = req_min_map.get(sid, 1)  # Prerequisites require at least L1.
        prov_lvl = int(proven_map[sid]["level"]) if sid in proven_map else 0
        gap_val = max(0, min_lvl - prov_lvl)
        prereqs = tax_map[sid]["prerequisites"]
        entry = {
            "skill_id": sid,
            "skill": tax_map[sid]["skill"],
            "category": tax_map[sid]["category"],
            "is_direct_requirement": is_direct,
            "prerequisites": prereqs,
            "prerequisite_names": [f"{p} {tax_map[p]['skill']}" for p in prereqs],
            "required_level": min_lvl,
            "proven_level": prov_lvl,
            "gap": gap_val,
            "met": gap_val == 0,
            "evidence_source": proven_map[sid]["evidence_source"] if sid in proven_map else "none",
        }
        gaps.append(entry)
        skill_gap_lookup[sid] = entry

    # Build ordered resource task queue respecting prerequisite order.
    task_queue: list[dict[str, Any]] = []
    for entry in gaps:
        if entry["met"]:
            continue
        sid = entry["skill_id"]
        min_lvl = entry["required_level"]
        skill_res = [r for r in resources if r["skill_id"] == sid]

        if not skill_res:
            # Honest fallback for S02, S26, S28 (absent from free_resources.csv).
            g = MISSING_RESOURCE_GUIDANCE.get(
                sid,
                {
                    "title": f"Offline Practice Milestone: {entry['skill']}",
                    "type": "self-practice (generated)",
                    "minutes": 60,
                    "data_use": "low",
                    "note": "No mock-kit resource ID covers this skill yet.",
                },
            )
            task_queue.append(
                {
                    "skill_id": sid,
                    "skill": entry["skill"],
                    "is_prerequisite": not entry["is_direct_requirement"],
                    "prerequisites": entry["prerequisites"],
                    "resource_id": None,
                    "title": g["title"],
                    "type": g["type"],
                    "minutes": g["minutes"],
                    "language": "English",
                    "data_use": g["data_use"],
                    "cost": "free",
                    "teaches_up_to_level": min_lvl,
                    "note": g["note"],
                    "is_mock_kit_resource": False,
                }
            )
            continue

        def res_priority(r: dict[str, Any]) -> tuple[int, int, int, int, int]:
            data_pen = 0 if (not effective_low_data or r["data_use"] == "low") else 1
            if r["language"] == preferred_lang:
                lang_pen = 0
            elif preferred_lang not in available_langs and r["language"] == "English":
                lang_pen = 0
            elif r["language"] == "English":
                lang_pen = 1
            else:
                lang_pen = 2
            format_pen = 1 if (effective_low_data and r["type"] == "video") else 0
            level_pen = 0 if r["teaches_up_to_level"] >= min_lvl else (min_lvl - r["teaches_up_to_level"])
            return (data_pen, lang_pen, format_pen, level_pen, r["minutes"])

        ranked = sorted(skill_res, key=res_priority)
        picked = ranked[:1]
        if ranked[0]["teaches_up_to_level"] < min_lvl and len(ranked) > 1:
            picked.append(ranked[1])

        for r in picked:
            task_queue.append(
                {
                    "skill_id": sid,
                    "skill": entry["skill"],
                    "is_prerequisite": not entry["is_direct_requirement"],
                    "prerequisites": entry["prerequisites"],
                    "resource_id": r["resource_id"],
                    "title": r["title"],
                    "type": r["type"],
                    "minutes": int(r["minutes"]),
                    "language": r["language"],
                    "data_use": r["data_use"],
                    "cost": r["cost"],
                    "teaches_up_to_level": int(r["teaches_up_to_level"]),
                    "note": (
                        f"Matched for low-data mode ({learner['connectivity']})."
                        if effective_low_data and r["data_use"] == "low"
                        else f"Covers up to L{r['teaches_up_to_level']} ({LEVEL_LABELS[int(r['teaches_up_to_level'])]})."
                    ),
                    "is_mock_kit_resource": True,
                }
            )

    # Pack tasks into Week 1, Week 2, ... respecting weekly_hours_available.
    # Oversized single resources (> weekly_minutes_cap) split cleanly across consecutive weeks.
    weeks: list[dict[str, Any]] = []
    cur_week_num = 1
    cur_items: list[dict[str, Any]] = []
    cur_minutes = 0

    def flush_week() -> None:
        nonlocal cur_week_num, cur_items, cur_minutes
        if not cur_items:
            return
        weeks.append(
            {
                "week": cur_week_num,
                "total_minutes": cur_minutes,
                "capacity_minutes": weekly_minutes_cap,
                "utilization_pct": round(min(100.0, (cur_minutes / weekly_minutes_cap) * 100.0), 0),
                "items": cur_items,
            }
        )
        cur_week_num += 1
        cur_items = []
        cur_minutes = 0

    for task in task_queue:
        remaining = int(task["minutes"])
        part = 1
        total_parts = max(1, math.ceil(remaining / weekly_minutes_cap))
        while remaining > 0:
            space = weekly_minutes_cap - cur_minutes
            if space <= 0:
                flush_week()
                space = weekly_minutes_cap

            if remaining <= space:
                item_copy = dict(task)
                item_copy["minutes"] = remaining
                if total_parts > 1:
                    item_copy["part_label"] = f"Part {part}/{total_parts}"
                cur_items.append(item_copy)
                cur_minutes += remaining
                remaining = 0
            elif cur_minutes > 0 and remaining <= weekly_minutes_cap:
                flush_week()
            else:
                alloc = min(space, remaining)
                item_copy = dict(task)
                item_copy["minutes"] = alloc
                item_copy["part_label"] = f"Part {part}/{total_parts}"
                cur_items.append(item_copy)
                cur_minutes += alloc
                remaining -= alloc
                part += 1
                flush_week()

    flush_week()

    direct_gaps = [g for g in gaps if g["is_direct_requirement"]]
    readiness_pct = (
        round(
            (sum(min(g["proven_level"], g["required_level"]) for g in direct_gaps)
             / max(1, sum(g["required_level"] for g in direct_gaps)))
            * 100.0
        )
        if direct_gaps
        else 100
    )

    return {
        "learner_id": learner_id,
        "role": role,
        "preferred_language": preferred_lang,
        "connectivity": learner["connectivity"],
        "device": learner["device"],
        "weekly_hours_available": learner["weekly_hours_available"],
        "low_data_applied": effective_low_data,
        "language_fallback_note": lang_fallback_note,
        "readiness_pct": int(readiness_pct),
        "total_weeks": len(weeks),
        "total_minutes": sum(w["total_minutes"] for w in weeks),
        "gaps": gaps,
        "weeks": weeks,
        "chart_series": [
            {
                "skill_id": g["skill_id"],
                "label": g["skill"],
                "proven": g["proven_level"],
                "required": g["required_level"],
                "is_prereq": not g["is_direct_requirement"],
            }
            for g in gaps
        ],
    }


def roadmap_to_csv(roadmap: dict[str, Any]) -> str:
    """Serialize a roadmap dictionary into a clean UTF-8 CSV download."""
    import io

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "week",
            "skill_id",
            "skill",
            "is_prerequisite",
            "prerequisites",
            "resource_id",
            "title",
            "part",
            "type",
            "minutes",
            "language",
            "data_use",
            "cost",
            "note",
        ]
    )
    for w in roadmap["weeks"]:
        for it in w["items"]:
            writer.writerow(
                [
                    f"Week {w['week']}",
                    it["skill_id"],
                    it["skill"],
                    "Yes" if it["is_prerequisite"] else "No",
                    " ".join(it["prerequisites"]),
                    it["resource_id"] or "GENERATED",
                    it["title"],
                    it.get("part_label", ""),
                    it["type"],
                    it["minutes"],
                    it["language"],
                    it["data_use"],
                    it["cost"],
                    it["note"],
                ]
            )
    return buf.getvalue()


# ---------------------------------------------------------------------------
# Recruiter Discovery (Blind Screening + Growth Over Time)
# ---------------------------------------------------------------------------

def discover_learners(
    query_id: str | None = None,
    skills: list[str] | None = None,
    min_level: int = 1,
    language: str | None = None,
    blind: bool = True,
    fresher_only: bool = False,
    limit: int = 12,
) -> dict[str, Any]:
    ds = load_datasets()
    tax_map = ds["taxonomy_map"]
    note_banner = None
    target_skills: list[str] = list(skills or [])
    accepted_langs: list[str] = [language] if language else []
    artefact_hint: str | None = None
    query_text = "Custom skill filter"

    if query_id and query_id in ds["queries_map"]:
        q = ds["queries_map"][query_id]
        query_text = q["need"]
        if query_id == "Q1":
            target_skills = ["S01", "S05"]
            min_level = 2
            fresher_only = True
            note_banner = "Mock dataset has no location field; matching proven Python (S01) & SQL (S05) freshers, zero college preference."
        elif query_id == "Q2":
            target_skills = ["S10", "S11", "S13", "S05"]
            min_level = 1
            accepted_langs = ["Hindi", "Kannada"]
            note_banner = "Filtering learners preferring Hindi or Kannada with proven data/analysis evidence."
        elif query_id == "Q3":
            target_skills = ["S23", "S20", "S24"]
            min_level = 1
            note_banner = "Ranking IT support candidates by troubleshooting, networking, and customer-handling evidence."
        elif query_id == "Q4":
            target_skills = ["S09", "S30", "S31", "S16"]
            min_level = 1
            note_banner = "Ranking QA candidates by testing, test-case design, attention to detail, and written reporting."
        elif query_id == "Q5":
            target_skills = ["S03", "S02", "S29"]
            min_level = 1
            artefact_hint = "website"
            note_banner = "Prioritizing learners with live website / JavaScript project artefacts (no URL field in mock data)."
        elif query_id == "Q6":
            target_skills = ["S24", "S16", "S17"]
            min_level = 1
            accepted_langs = ["Kannada"]
            note_banner = "Single 'preferred_language' field in mock kit; matching Kannada speakers with English-ready communication evidence."

    try:
        from db import latest_sessions_by_learner
        latest_by_learner = latest_sessions_by_learner()
    except Exception:
        latest_by_learner = {}

    candidates: list[dict[str, Any]] = []
    for learner in ds["learners_list"]:
        lid = learner["learner_id"]
        if accepted_langs and learner["preferred_language"] not in accepted_langs:
            continue

        baseline = compute_baseline_profile(lid)
        proven = baseline["skills"]
        # Merge active session updates if any exist for this learner (pick latest).
        latest_session = latest_by_learner.get(lid)
        merged = {k: dict(v) for k, v in proven.items()}
        if latest_session:
            for sk_id, upd in latest_session.get("skill_updates", {}).items():
                merged[sk_id] = dict(upd)

        matched_skills = []
        match_score = 0.0
        for sk in target_skills:
            lvl = int(merged[sk]["level"]) if sk in merged else 0
            if lvl >= min_level:
                matched_skills.append({"skill_id": sk, "skill": tax_map[sk]["skill"], "level": lvl})
                match_score += 2.0 + 0.5 * lvl
            elif lvl > 0:
                matched_skills.append({"skill_id": sk, "skill": tax_map[sk]["skill"], "level": lvl})
                match_score += 0.6 * lvl

        artefacts = learner.get("artefacts", [])
        if artefact_hint and any(artefact_hint in a.lower() for a in artefacts):
            match_score += 3.0
        elif artefacts and any("no projects" not in a.lower() for a in artefacts):
            match_score += 0.4

        if not target_skills:
            match_score += baseline["global_level"] * 1.5 + baseline["accuracy"] * 2.0

        # Require at least one signal if skills were specified.
        if target_skills and match_score < 0.8:
            continue

        # Build before vs. after growth series.
        growth_series = list(baseline["growth_baseline"])
        if latest_session:
            post_theta = float(latest_session["theta"])
            growth_series.append(
                {
                    "stage": "Live Assessment",
                    "theta": post_theta,
                    "level": theta_to_level(post_theta),
                    "accuracy": round(
                        sum(1 for r in latest_session["responses"] if r["correct"])
                        / max(1, len(latest_session["responses"])),
                        2,
                    ),
                }
            )
        else:
            # Show projected post-roadmap target for recruiter growth preview.
            role_id = learner["target_role"]
            avg_req = float(np.mean([r["min_level"] for r in ds["roles_map"][role_id]["required_skills"]]))
            growth_series.append(
                {
                    "stage": "Role Target",
                    "theta": round(-0.9 + 0.72 * avg_req, 2),
                    "level": int(round(avg_req)),
                    "accuracy": None,
                }
            )

        top_proven = sorted(merged.values(), key=lambda x: (-x["level"], x["skill_id"]))[:6]
        row: dict[str, Any] = {
            "learner_id": lid,
            "display_label": f"Candidate {lid}" if blind else f"{learner['first_name']} ({lid})",
            "preferred_language": learner["preferred_language"],
            "target_role": learner["target_role"],
            "target_role_title": ds["roles_map"][learner["target_role"]]["title"],
            "connectivity": learner["connectivity"],
            "device": learner["device"],
            "weekly_hours_available": learner["weekly_hours_available"],
            "match_score": round(match_score, 2),
            "matched_skills": matched_skills,
            "top_proven_skills": [
                {
                    "skill_id": s["skill_id"],
                    "skill": s["skill"],
                    "level": s["level"],
                    "level_label": s["level_label"],
                    "evidence_source": s["evidence_source"],
                }
                for s in top_proven
            ],
            "artefacts": artefacts,
            "baseline_level": baseline["global_level"],
            "baseline_theta": baseline["global_theta"],
            "has_live_session": latest_session is not None,
            "growth_series": growth_series,
            "blind_mode": blind,
        }
        # Only expose demographic/credential proxy fields when blind screening is explicitly OFF.
        if not blind:
            row["first_name"] = learner["first_name"]
            row["gender"] = learner["gender"]
            row["college_tier"] = learner["college_tier"]
            row["marks_percent"] = learner["marks_percent"]

        candidates.append(row)

    candidates.sort(key=lambda c: (-c["match_score"], -c["baseline_level"], c["learner_id"]))
    return {
        "query_id": query_id,
        "query_text": query_text,
        "target_skills": [
            {"skill_id": s, "skill": tax_map[s]["skill"]} for s in target_skills if s in tax_map
        ],
        "blind": blind,
        "note": note_banner,
        "total_matches": len(candidates),
        "candidates": candidates[:limit],
    }
