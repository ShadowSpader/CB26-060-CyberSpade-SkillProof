"""SkillProof AI Assistant powered by LangChain + Google Gemini (Free Tier).

DESIGN & FAIRNESS GUARDRAILS:
- Strictly a companion Q&A / study-guidance assistant. It NEVER replaces or
  alters engine.score_open_answer(), credentials.py, or fairness_audit.py.
- Reads GEMINI_API_KEY (or GOOGLE_API_KEY) from environment variables or a local
  `.env` file (never hardcoded in source).
- Never sends PII or protected demographic fields (name, email, gender,
  college_name, college_tier, marks_percent, home_language) to the LLM.
- Gracefully falls back to a grounded local SkillProof helper when offline or
  when no API key is configured, clearly labeling the active provider mode.
"""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from typing import Any

from engine import load_datasets

BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = BASE_DIR / ".env"
DEFAULT_MODEL = "gemini-3.5-flash-lite"

SYSTEM_PROMPT = """You are SkillProof AI, a concise, helpful assistant inside SkillProof (CodeBharat 2026 Phase 2 · Problem Statement 3 · Team CyberSpade CB26-060).

Grounded facts about SkillProof:
- Mission: Replace college-tier and marks cutoffs with observed task proof, blind screening, and fair hiring.
- Adaptive Assessment: IRT-lite 1PL Rasch model over 40 items (Python predict_output + MCQs). Tracks response timing and flags anti-cheat signals (<3s critical, <6s warning, textbook jargon dumps, generic team-only claims, claimed-vs-proven gaps).
- Multilingual Open-Answer Scorer: Strictly blind local rubric scorer in English (en), Hindi (hi), and Kannada (kn) on the 0–4 scale (None, Beginner, Working, Strong, Advanced). Accepts zero protected attributes (no name, gender, college tier, marks, or home language). Achieves 0.0000 probe-pair variance (5/5 sets, 20 rows) and 22/22 exact match calibration (MAE 0.0).
- Mock Cohort Evidence: 120 learners, 1,680 past attempts. 29 of 66 Tier-3 learners beat the Tier-1 average ability θ (-0.04).
- Gap Map & Roadmaps: 32 skills (taxonomy.csv), 8 roles (J01–J08), 60 free resources. Uses DFS topological sort so prerequisites come first, respects weekly_hours_available, and prioritizes low-data non-video resources when connectivity is patchy or 2G / Low-Data Mode is active. Skills S02, S26, and S28 have honest generated offline practice milestones.
- Blind Credentials: HMAC-SHA256 signed canonical JSON strictly omitting college_name, college_tier, marks_percent, gender, home_language, and first_name. Even a 1-character edit returns TAMPERED.
- Portals: Unified Student Portal (profile, skills, adaptive quiz, growth/roadmap, opportunities, applications, feedback) and Employer Portal (overview, create opportunity, blind student discovery, shortlist, 2–4 candidate comparison, status updates, feedback) sharing one SQLite WAL database with salted scrypt passwords, SHA-256 session tokens, and strict RBAC.
- Offline & Languages: Zero external CDN dependencies, 2G / Low-Data Mode toggle, Capacitor Android wrapper, and all 22 Eighth Schedule Indian languages + English (full UI + calibrated scorer for EN/HI/KN; core/starter packs for the rest with RTL support for ur, ks, sd).

Strict rules:
1. Keep answers crisp, structured, and easy to scan (3–6 short sentences or brief bullets).
2. Never claim to officially score assessments, issue credentials, or change application statuses - direct users to the relevant SkillProof module for official actions.
3. Never ask for passwords, API keys, or personal/demographic details.
4. Reply in the user's language (if they write in Hindi or Kannada, reply in Hindi or Kannada).
5. Active UI context: mode={mode}, ui_language={language}.
6. Do not use em dashes (use commas, colons, periods, or hyphens instead).
"""

SUGGESTED_QUESTIONS = [
    "How does blind screening work?",
    "How is my skill scored without bias?",
    "How does the weekly roadmap work?",
    "Explain HMAC-SHA256 credentials",
]


def _load_dotenv_if_present() -> None:
    """Minimal stdlib .env parser (does not overwrite already-set env vars)."""
    if not ENV_PATH.exists():
        return
    try:
        for raw_line in ENV_PATH.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = val
    except Exception:
        pass


def _get_api_key() -> str | None:
    _load_dotenv_if_present()
    key = (os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or "").strip()
    return key or None


def _get_model_name() -> str:
    _load_dotenv_if_present()
    return (os.environ.get("GEMINI_MODEL") or DEFAULT_MODEL).strip() or DEFAULT_MODEL


def _langchain_available() -> bool:
    try:
        import langchain_core  # noqa: F401
        import langchain_google_genai  # noqa: F401
        return True
    except ImportError:
        return False


def get_ai_status() -> dict[str, Any]:
    """Return non-secret readiness metadata for the Ask AI widget."""
    has_key = _get_api_key() is not None
    lc_ok = _langchain_available()
    model = _get_model_name()
    live = has_key and lc_ok
    return {
        "live_gemini": live,
        "api_key_configured": has_key,
        "langchain_installed": lc_ok,
        "model": model,
        "provider": "langchain_gemini" if live else "offline_fallback",
        "privacy_note": "Zero PII, college, marks, gender, or home_language sent to the LLM.",
        "suggestions": list(SUGGESTED_QUESTIONS),
    }


@lru_cache(maxsize=4)
def _build_chain_cached(model_name: str, api_key: str):
    """Build and cache the LangChain ChatGoogleGenerativeAI prompt pipeline."""
    from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
    from langchain_google_genai import ChatGoogleGenerativeAI

    llm = ChatGoogleGenerativeAI(
        model=model_name,
        google_api_key=api_key,
        max_output_tokens=600,
        max_retries=1,
    )
    prompt = ChatPromptTemplate.from_messages(
        [
            ("system", SYSTEM_PROMPT),
            MessagesPlaceholder(variable_name="history"),
            ("human", "{question}"),
        ]
    )
    return prompt | llm


def _normalize_content(content: Any) -> str:
    """Handle both plain string and multipart list responses from Gemini 2.5."""
    if isinstance(content, str):
        return content.strip()
    if isinstance(content, list):
        parts: list[str] = []
        for item in content:
            if isinstance(item, str):
                parts.append(item)
            elif isinstance(item, dict) and item.get("type") == "text":
                parts.append(str(item.get("text", "")))
        return "\n".join(p.strip() for p in parts if p.strip()).strip()
    return str(content or "").strip()


def _offline_reply(question: str, language: str = "en") -> str:
    """Honest, grounded offline SkillProof helper when no key or no Wi-Fi."""
    q = question.lower()
    ds = load_datasets()
    n_skills = len(ds["taxonomy_list"])
    n_roles = len(ds["roles_list"])
    n_res = len(ds["resources_list"])

    if any(k in q for k in ("blind", "screen", "college", "marks", "tier", "recruiter", "bias")):
        return (
            "**How Blind Screening Works in SkillProof:**\n"
            "- When **Blind Screening ON** (default), the backend API completely omits `first_name`, `gender`, `college_tier`, and `marks_percent` from candidate results.\n"
            "- Recruiters filter and shortlist purely by proven task levels, project artefacts, preferred language, and growth trajectory.\n"
            "- In the mock cohort of 120 learners, **29/66 Tier-3 learners beat the Tier-1 average ability (θ = -0.04)**."
        )
    if any(k in q for k in ("score", "fair", "probe", "rubric", "hindi", "kannada", "open", "anti-cheat", "cheat")):
        return (
            "**How Bias-Free Scoring & Anti-Cheat Work:**\n"
            "- **Adaptive Quiz (IRT-lite):** 4 alternating Python output & concept questions step difficulty dynamically using Rasch ability `θ`.\n"
            "- **Open-Answer Scorer (EN / HI / KN):** Accepts *only* `answer_text`, `prompt_id`, and `language` - zero protected inputs - returning level `0–4` plus plain-English reason bullets.\n"
            "- **Verified Audit:** `0.0000` variance across all 20 rows in `probe_pairs.csv` and `22/22` exact match calibration.\n"
            "- **Anti-Cheat:** Flags impossibly fast `<3s` answers, `<6s` rushed pace, memorised jargon, team-only claims, and claimed-vs-proven gaps."
        )
    if any(k in q for k in ("credential", "badge", "hmac", "sha", "tamper", "verify", "json")):
        return (
            "**How Blind Tamper-Proof Credentials Work:**\n"
            "- SkillProof issues a canonical sorted JSON badge signed with **HMAC-SHA256** (`credentials.py`).\n"
            "- It strictly omits `college_name`, `college_tier`, `marks_percent`, `gender`, `home_language`, and `first_name`.\n"
            "- Changing even **1 character** in any field or signature triggers **TAMPERED** via constant-time `hmac.compare_digest` verification - try **Simulate Tampering** in View 3!"
        )
    if any(k in q for k in ("roadmap", "gap", "prereq", "week", "plan", "resource", "2g", "low-data", "offline")):
        return (
            f"**How Your Low-Data Weekly Roadmap Works:**\n"
            f"- SkillProof expands transitive prerequisites across **{n_skills} skills** (`taxonomy.csv`) using DFS topological sort so foundations always come first.\n"
            f"- Ranks **{n_res} free resources** across **{n_roles} target roles (`J01`–`J08`)** by `(data_use, language, non-video format, level, minutes)` and packs them within `weekly_hours_available`.\n"
            "- Toggle **2G / Low-Data Mode** in the top header to prioritize text-first low-data resources and strip shadows/animations."
        )
    if any(k in q for k in ("gemini", "api", "key", "langchain", "setup", "enable", "llm")):
        return (
            "**How to Enable Live Google Gemini (Free Tier) via LangChain:**\n"
            "- Get a free API key from Google AI Studio (`aistudio.google.com`).\n"
            "- Copy `.env.example` to `.env` in the project root and set `GEMINI_API_KEY=your_key_here`.\n"
            "- Restart `uvicorn` - SkillProof AI automatically switches to **LangChain + `gemini-3.5-flash-lite`** with zero code changes."
        )
    if any(k in q for k in ("start", "login", "student", "employer", "apply", "shortlist", "compare")):
        return (
            "**Quick Start Guide:**\n"
            "- **Students:** Register or sign in via *Student Login* → complete *My Profile* → take an *Adaptive Assessment* → check *My Growth* roadmap → apply to roles & track feedback.\n"
            "- **Employers:** Sign in via *Employer Login* → create an opportunity → *Discover Students* with Blind Screening ON → shortlist, compare 2–4 candidates side-by-side, and update statuses.\n"
            "- **Judges:** Open **5-Module Lab** directly from the top navigation to test adaptive stepping, roadmaps, HMAC tamper detection, recruiter queries, and the fairness audit."
        )

    prefix = ""
    if language == "hi":
        prefix = "*(ऑफ़लाइन मोड - लाइव Gemini उत्तर के लिए `.env` में `GEMINI_API_KEY` जोड़ें।)*\n\n"
    elif language == "kn":
        prefix = "*(ಆಫ್‌ಲೈನ್ ಮೋಡ್ - ಲೈವ್ Gemini ಉತ್ತರಕ್ಕಾಗಿ `.env` ನಲ್ಲಿ `GEMINI_API_KEY` ಸೇರಿಸಿ.)*\n\n"

    return (
        f"{prefix}**I'm SkillProof AI (Offline Helper Mode).** You can ask me about:\n"
        "- **Blind screening** & hidden-talent stats (`29/66` Tier-3 > Tier-1 avg)\n"
        "- **Adaptive scoring & fairness** (`0.0000` probe variance, `22/22` EN/HI/KN calibration)\n"
        "- **Prerequisite roadmaps** & **2G / Low-Data Mode**\n"
        "- **HMAC-SHA256 tamper-proof credentials**\n"
        "- **Enabling live Google Gemini** via LangChain (`.env` → `GEMINI_API_KEY`)"
    )


def ask_skillproof_ai(
    question: str,
    history: list[dict[str, str]] | None = None,
    language: str = "en",
    mode: str = "landing",
) -> dict[str, Any]:
    """Answer a user question via LangChain + Google Gemini, or honest offline fallback."""
    clean_q = str(question or "").strip()
    if not clean_q:
        raise ValueError("Please enter a question.")
    if len(clean_q) > 2000:
        clean_q = clean_q[:2000]

    api_key = _get_api_key()
    model_name = _get_model_name()
    lc_ok = _langchain_available()

    if not api_key or not lc_ok:
        notice = (
            "Offline helper active - add GEMINI_API_KEY to .env for live Gemini (LangChain)."
            if lc_ok
            else "Offline helper active - install langchain-google-genai to enable live Gemini."
        )
        return {
            "reply": _offline_reply(clean_q, language=language),
            "provider": "offline_fallback",
            "model": "local-faq",
            "live_gemini": False,
            "notice": notice,
        }

    try:
        from langchain_core.messages import AIMessage, HumanMessage

        lc_history = []
        for msg in (history or [])[-6:]:
            role = str(msg.get("role", "")).lower()
            content = str(msg.get("content", "")).strip()[:800]
            if not content:
                continue
            if role == "user":
                lc_history.append(HumanMessage(content=content))
            elif role == "assistant":
                lc_history.append(AIMessage(content=content))

        chain = _build_chain_cached(model_name, api_key)
        ai_msg = chain.invoke(
            {
                "mode": str(mode or "landing")[:32],
                "language": str(language or "en")[:12],
                "history": lc_history,
                "question": clean_q,
            }
        )
        reply_text = _normalize_content(ai_msg.content)
        if not reply_text:
            raise RuntimeError("Empty response from Gemini.")
        return {
            "reply": reply_text,
            "provider": "langchain_gemini",
            "model": model_name,
            "live_gemini": True,
            "notice": None,
        }
    except Exception as exc:
        err_short = type(exc).__name__
        return {
            "reply": _offline_reply(clean_q, language=language),
            "provider": "offline_fallback",
            "model": "local-faq",
            "live_gemini": False,
            "notice": f"Live Gemini unavailable ({err_short}) - showing offline SkillProof help.",
        }
