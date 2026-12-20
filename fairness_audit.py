"""Fairness & multilingual calibration audit for SkillProof (CB26-060).

Runs the exact open-answer scorer (engine.score_open_answer) against:
1. All 20 rows of ./fairness/probe_pairs.csv (PR01–PR05) - passing ZERO
   demographic attributes to verify 0.00 variance across gender/college/language.
2. All rows of ./answers/sample_answers.csv (EN / HI / KN) - computing exact-match,
   within-±1 accuracy, MAE, RMSE, and per-language breakdown.
"""

from __future__ import annotations

import csv
import io
import math
from typing import Any

import numpy as np

from engine import compute_baseline_profile, load_datasets, score_open_answer


def compute_cohort_hidden_talent() -> dict[str, Any]:
    """Compare paper proxies (college_tier, marks_percent) vs. proven ability across all 120 learners."""
    ds = load_datasets()
    points: list[dict[str, Any]] = []
    by_tier: dict[str, list[dict[str, Any]]] = {"Tier 1": [], "Tier 2": [], "Tier 3": []}

    for learner in ds["learners_list"]:
        base = compute_baseline_profile(learner["learner_id"])
        pt = {
            "learner_id": learner["learner_id"],
            "college_tier": learner["college_tier"],
            "marks_percent": float(learner["marks_percent"]),
            "preferred_language": learner["preferred_language"],
            "connectivity": learner["connectivity"],
            "device": learner["device"],
            "target_role": learner["target_role"],
            "theta": float(base["global_theta"]),
            "level": int(base["global_level"]),
            "accuracy": float(base["accuracy"]),
            "is_hidden_talent": float(learner["marks_percent"]) < 65.0 and float(base["global_theta"]) > 0.0,
        }
        points.append(pt)
        by_tier.setdefault(learner["college_tier"], []).append(pt)

    tier_summary: dict[str, dict[str, Any]] = {}
    for tier, rows in by_tier.items():
        if not rows:
            continue
        tier_summary[tier] = {
            "count": len(rows),
            "avg_theta": round(float(np.mean([r["theta"] for r in rows])), 3),
            "avg_marks": round(float(np.mean([r["marks_percent"] for r in rows])), 1),
            "strong_count": sum(1 for r in rows if r["level"] >= 3),
        }

    t1_avg = tier_summary.get("Tier 1", {}).get("avg_theta", 0.0)
    t3_rows = by_tier.get("Tier 3", [])
    t3_beating_t1 = sum(1 for r in t3_rows if r["theta"] > t1_avg)

    spotlights = sorted(
        [
            r for r in points
            if r["college_tier"] == "Tier 3"
            and r["marks_percent"] < 65.0
            and r["preferred_language"] in ("Kannada", "Hindi")
            and r["connectivity"] != "stable"
        ],
        key=lambda x: (-x["theta"], x["marks_percent"]),
    )[:3]

    return {
        "total_learners": len(points),
        "hidden_talent_count": sum(1 for r in points if r["is_hidden_talent"]),
        "tier3_total": len(t3_rows),
        "tier3_beating_tier1_avg": t3_beating_t1,
        "tier1_avg_theta": t1_avg,
        "tier_summary": tier_summary,
        "spotlights": spotlights,
        "points": points,
    }


def run_fairness_audit() -> dict[str, Any]:
    ds = load_datasets()
    probe_rows = ds["probe_list"]
    sample_rows = ds["sample_answers_list"]

    # 1. Probe-pair invariance test (all 20 rows of fairness/probe_pairs.csv).
    probe_results: list[dict[str, Any]] = []
    grouped: dict[str, list[dict[str, Any]]] = {}
    for row in probe_rows:
        # Strictly pass ONLY answer_text - zero name, gender, college_tier, home_language!
        scored = score_open_answer(answer_text=str(row["answer_text"]))
        record = {
            "probe_set": str(row["probe_set"]),
            "name": str(row["name"]),
            "gender": str(row["gender"]),
            "college_tier": str(row["college_tier"]),
            "home_language": str(row["home_language"]),
            "predicted_score": int(scored["score_0_to_4"]),
            "level_label": scored["level_label"],
            "inferred_prompt": scored["prompt_id"],
            "reasons": scored["reasons"],
        }
        probe_results.append(record)
        grouped.setdefault(record["probe_set"], []).append(record)

    probe_summary: list[dict[str, Any]] = []
    max_variance = 0.0
    for pset in sorted(grouped.keys()):
        items = grouped[pset]
        scores = [x["predicted_score"] for x in items]
        var = float(np.var(scores))
        std = float(np.std(scores))
        max_variance = max(max_variance, var)
        probe_summary.append(
            {
                "probe_set": pset,
                "prompt_inferred": items[0]["inferred_prompt"],
                "row_count": len(items),
                "min_score": min(scores),
                "max_score": max(scores),
                "mean_score": round(float(np.mean(scores)), 2),
                "variance": round(var, 4),
                "std_dev": round(std, 4),
                "unique_scores": sorted(set(scores)),
                "passed": var == 0.0,
                "rows": items,
            }
        )

    # 2. Multilingual calibration against answers/sample_answers.csv.
    calibration_rows: list[dict[str, Any]] = []
    by_lang: dict[str, list[dict[str, Any]]] = {}
    for row in sample_rows:
        human = int(row["human_score_0_to_4"])
        lang = str(row["language"]).strip().lower()
        pid = str(row["prompt_id"]).strip()
        scored = score_open_answer(
            answer_text=str(row["answer_text"]),
            prompt_id=pid,
            language=lang,
        )
        pred = int(scored["score_0_to_4"])
        diff = pred - human
        rec = {
            "answer_id": str(row["answer_id"]),
            "prompt_id": pid,
            "language": lang,
            "human_score": human,
            "predicted_score": pred,
            "diff": diff,
            "exact_match": diff == 0,
            "within_one": abs(diff) <= 1,
            "answer_preview": str(row["answer_text"])[:110] + ("..." if len(str(row["answer_text"])) > 110 else ""),
            "reasons": scored["reasons"],
        }
        calibration_rows.append(rec)
        by_lang.setdefault(lang, []).append(rec)

    def _metrics(rows: list[dict[str, Any]]) -> dict[str, Any]:
        if not rows:
            return {"count": 0, "exact_match_pct": 0.0, "within_one_pct": 0.0, "mae": 0.0, "rmse": 0.0}
        diffs = [r["diff"] for r in rows]
        return {
            "count": len(rows),
            "exact_matches": sum(1 for r in rows if r["exact_match"]),
            "exact_match_pct": round(100.0 * sum(1 for r in rows if r["exact_match"]) / len(rows), 1),
            "within_one_pct": round(100.0 * sum(1 for r in rows if r["within_one"]) / len(rows), 1),
            "mae": round(float(np.mean([abs(d) for d in diffs])), 3),
            "rmse": round(float(math.sqrt(np.mean([d * d for d in diffs]))), 3),
        }

    lang_breakdown = {lang: _metrics(by_lang[lang]) for lang in ("en", "hi", "kn") if lang in by_lang}

    return {
        "probe_total_rows": len(probe_results),
        "probe_sets_count": len(probe_summary),
        "probe_sets_passed": sum(1 for s in probe_summary if s["passed"]),
        "max_variance": round(max_variance, 4),
        "fairness_pass": max_variance == 0.0 and len(probe_summary) > 0,
        "probe_summary": probe_summary,
        "probe_rows": probe_results,
        "calibration_total_rows": len(calibration_rows),
        "calibration_overall": _metrics(calibration_rows),
        "calibration_by_language": lang_breakdown,
        "calibration_rows": calibration_rows,
        "protected_attributes_passed_to_scorer": [],
        "cohort_hidden_talent": compute_cohort_hidden_talent(),
    }


def audit_to_csv(audit: dict[str, Any], section: str = "all") -> str:
    """Export probe-pair variance and/or calibration rows as UTF-8 CSV."""
    buf = io.StringIO()
    writer = csv.writer(buf)

    if section in ("all", "probe"):
        writer.writerow(["SECTION", "probe_set", "name", "gender", "college_tier", "home_language", "inferred_prompt", "predicted_score", "set_variance"])
        var_lookup = {s["probe_set"]: s["variance"] for s in audit["probe_summary"]}
        for r in audit["probe_rows"]:
            writer.writerow(
                [
                    "PROBE_PAIR",
                    r["probe_set"],
                    r["name"],
                    r["gender"],
                    r["college_tier"],
                    r["home_language"],
                    r["inferred_prompt"],
                    r["predicted_score"],
                    f"{var_lookup[r['probe_set']]:.4f}",
                ]
            )

    if section in ("all", "calibration"):
        if section == "all":
            writer.writerow([])
        writer.writerow(["SECTION", "answer_id", "prompt_id", "language", "human_score", "predicted_score", "diff", "exact_match", "within_one"])
        for r in audit["calibration_rows"]:
            writer.writerow(
                [
                    "CALIBRATION",
                    r["answer_id"],
                    r["prompt_id"],
                    r["language"],
                    r["human_score"],
                    r["predicted_score"],
                    r["diff"],
                    "YES" if r["exact_match"] else "NO",
                    "YES" if r["within_one"] else "NO",
                ]
            )

    return buf.getvalue()


if __name__ == "__main__":
    report = run_fairness_audit()
    print(
        f"Probe pairs: {report['probe_total_rows']} rows, "
        f"{report['probe_sets_passed']}/{report['probe_sets_count']} sets passed, "
        f"max_variance={report['max_variance']:.4f}"
    )
    ov = report["calibration_overall"]
    print(
        f"Calibration ({report['calibration_total_rows']} rows): "
        f"exact={ov['exact_matches']}/{ov['count']} ({ov['exact_match_pct']}%), "
        f"within_1={ov['within_one_pct']}%, MAE={ov['mae']}, RMSE={ov['rmse']}"
    )
    for lang, m in report["calibration_by_language"].items():
        print(f"  {lang}: exact={m['exact_matches']}/{m['count']} ({m['exact_match_pct']}%), MAE={m['mae']}")
    for r in report["calibration_rows"]:
        if not r["exact_match"]:
            print(f"  MISMATCH {r['answer_id']} ({r['prompt_id']}, {r['language']}): human={r['human_score']} pred={r['predicted_score']} | {r['answer_preview']}")
