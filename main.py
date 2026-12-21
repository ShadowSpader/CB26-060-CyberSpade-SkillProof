"""SkillProof FastAPI server (CodeBharat 2026 PS3 · Team CyberSpade CB26-060).

Serves the offline-ready 5-view SPA at `/` and REST endpoints under `/api/*`.
Run locally with:
    uvicorn main:app --reload
"""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from ai_assistant import ask_skillproof_ai, get_ai_status
from auth import get_optional_user
from credentials import SigningSecretError, issue_credential, signing_secret_status, verify_credential
from db import db_backend, ensure_db_ready, upsert_verified_skills_and_record
from runtime import ON_VERCEL, cors_origins
from engine import (
    LEVEL_DESCRIPTIONS,
    LEVEL_LABELS,
    PROMPT_TRANSLATIONS,
    build_claimed_vs_proven,
    build_roadmap,
    compute_baseline_profile,
    discover_learners,
    evaluate_anti_cheat_summary,
    get_learner_any,
    get_session,
    load_datasets,
    record_open_answer_in_session,
    roadmap_to_csv,
    start_adaptive_session,
    submit_adaptive_answer,
)
from fairness_audit import audit_to_csv, compute_cohort_hidden_talent, run_fairness_audit
from portal_routes import portal_router

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Local/dev: initialise eagerly so problems surface at boot. Serverless (Vercel): never touch the
    # database at startup; it is initialised lazily on the first /api request (see _ensure_db middleware).
    if not ON_VERCEL:
        ensure_db_ready()
    yield


app = FastAPI(
    title="SkillProof API",
    description="Blind, multilingual, prerequisite-aware skill verification & hiring platform (CodeBharat 2026 PS3).",
    version="2.0.0",
    lifespan=lifespan,
)

# Enable CORS so mobile / LAN clients can call /api/* directly over Wi-Fi/hotspot.
# Keep allow_credentials=False when allow_origins=["*"] (Bearer tokens work via Authorization header).
# Origins come from SKILLPROOF_CORS_ORIGINS; default "*" locally, same-origin only in production.
_CORS_ORIGINS = cors_origins()
if _CORS_ORIGINS:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=_CORS_ORIGINS,
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
app.include_router(portal_router)


@app.middleware("http")
async def _ensure_db(request, call_next):
    p = request.url.path
    if p.startswith("/api/") and p != "/api/health":
        try:
            await run_in_threadpool(ensure_db_ready)
        except Exception as exc:  # surface a clear 503 instead of an opaque platform 500
            return JSONResponse(
                status_code=503,
                content={"detail": f"Database unavailable: {type(exc).__name__}. Check server logs."},
            )
    return await call_next(request)


@app.middleware("http")
async def _no_stale_static_cache(request, call_next):
    response = await call_next(request)
    p = request.url.path
    if p == "/" or (p.startswith("/static/") and p.endswith((".js", ".css", ".html"))):
        response.headers["Cache-Control"] = "no-store, max-age=0"
    return response


# ---------------------------------------------------------------------------
# Request models
# ---------------------------------------------------------------------------

class StartAssessRequest(BaseModel):
    learner_id: str = Field(..., examples=["L001"])
    language: str = Field(default="en", examples=["en", "hi", "kn"])
    total_questions: int = Field(default=4, ge=1, le=8)


class NextAssessRequest(BaseModel):
    session_id: str
    item_id: str
    answer: str
    seconds_taken: float = Field(..., ge=0.0)


class OpenAssessRequest(BaseModel):
    learner_id: str
    prompt_id: str = Field(default="P1", examples=["P1", "P2", "P3"])
    answer_text: str
    language: str | None = Field(default=None, examples=["en", "hi", "kn"])
    session_id: str | None = None


class IssueCredentialRequest(BaseModel):
    learner_id: str
    role_id: str | None = None
    session_id: str | None = None


class VerifyCredentialRequest(BaseModel):
    credential_json: str


# ---------------------------------------------------------------------------
# SPA Root & Health
# ---------------------------------------------------------------------------

@app.exception_handler(SigningSecretError)
async def _signing_secret_error(_request, exc: SigningSecretError) -> JSONResponse:
    return JSONResponse(status_code=503, content={"detail": str(exc)})


@app.get("/", include_in_schema=False)
def serve_index() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/health")
def health() -> dict[str, Any]:
    ds = load_datasets()
    return {
        "status": "ok",
        "app": "SkillProof",
        "team": "CyberSpade (CB26-060)",
        "offline_mode": True,
        "datasets": {
            "skills": len(ds["taxonomy_list"]),
            "roles": len(ds["roles_list"]),
            "learners": len(ds["learners_list"]),
            "past_attempts": int(len(ds["past_attempts_df"])),
            "items": len(ds["items_list"]),
            "prompts": len(ds["prompts_map"]),
            "sample_answers": len(ds["sample_answers_list"]),
            "resources": len(ds["resources_list"]),
            "recruiter_queries": len(ds["queries_list"]),
            "probe_pairs": len(ds["probe_list"]),
        },
        # Additive, non-sensitive deployment diagnostics (no secrets, no connection strings).
        "runtime": {
            "database_backend": db_backend(),
            "signing_secret_ok": signing_secret_status()["ok"],
            "on_vercel": ON_VERCEL,
        },
    }


@app.get("/api/meta")
def get_meta() -> dict[str, Any]:
    ds = load_datasets()
    # Provide real EN / HI / KN demo snippets from sample_answers.csv for quick-fill buttons.
    demo_answers: dict[str, dict[str, list[dict[str, Any]]]] = {}
    for row in ds["sample_answers_list"]:
        pid = str(row["prompt_id"])
        lang = str(row["language"])
        score = int(row["human_score_0_to_4"])
        if score in (1, 2, 3, 4):
            demo_answers.setdefault(pid, {}).setdefault(lang, []).append(
                {
                    "answer_id": str(row["answer_id"]),
                    "human_score": score,
                    "label": f"{lang.upper()} · L{score} ({row['answer_id']})",
                    "answer_text": str(row["answer_text"]),
                }
            )

    prompts_enriched = []
    for pid, text_en in ds["prompts_map"].items():
        prompts_enriched.append(
            {
                "prompt_id": pid,
                "text": PROMPT_TRANSLATIONS.get(pid, {"en": text_en}),
                "demos": demo_answers.get(pid, {}),
            }
        )

    return {
        "levels": [
            {"level": lvl, "label": LEVEL_LABELS[lvl], "description": LEVEL_DESCRIPTIONS[lvl]}
            for lvl in range(5)
        ],
        "skills": ds["taxonomy_list"],
        "roles": ds["roles_list"],
        "prompts": prompts_enriched,
        "recruiter_queries": ds["queries_list"],
        "languages": [
            {"code": "en", "label": "English", "speech_locale": "en-IN"},
            {"code": "hi", "label": "हिन्दी (Hindi)", "speech_locale": "hi-IN"},
            {"code": "kn", "label": "ಕನ್ನಡ (Kannada)", "speech_locale": "kn-IN"},
        ],
        "cohort_insights": {
            k: v for k, v in compute_cohort_hidden_talent().items() if k != "points"
        },
    }


# ---------------------------------------------------------------------------
# Learners
# ---------------------------------------------------------------------------

@app.get("/api/learners")
def list_learners(blind: bool = Query(default=False)) -> dict[str, Any]:
    ds = load_datasets()
    out: list[dict[str, Any]] = []
    for l in ds["learners_list"]:
        lid = l["learner_id"]
        role = ds["roles_map"].get(l["target_role"], {})
        item: dict[str, Any] = {
            "learner_id": lid,
            "display_label": f"Candidate {lid}" if blind else f"{lid} - {l['first_name']}",
            "preferred_language": l["preferred_language"],
            "device": l["device"],
            "connectivity": l["connectivity"],
            "weekly_hours_available": l["weekly_hours_available"],
            "target_role": l["target_role"],
            "target_role_title": role.get("title", l["target_role"]),
            "claimed_count": len(l.get("claimed_skills", [])),
            "artefact_count": len(l.get("artefacts", [])),
        }
        if not blind:
            item["first_name"] = l["first_name"]
            item["gender"] = l["gender"]
            item["college_tier"] = l["college_tier"]
            item["marks_percent"] = l["marks_percent"]
        out.append(item)
    return {"count": len(out), "blind": blind, "learners": out}


def _check_assessment_rbac(learner_id: str, user: dict[str, Any] | None) -> None:
    """Block employers from editing any student assessment records; students only submit for themselves."""
    if user and user["role"] == "employer":
        raise HTTPException(
            status_code=403,
            detail="Access denied: Employers cannot start or modify student assessment records.",
        )
    if user and user["role"] == "student" and user.get("learner_id") and learner_id != user["learner_id"]:
        raise HTTPException(
            status_code=403,
            detail="Access denied: You can only complete assessments for your own student account.",
        )


@app.get("/api/learners/{learner_id}")
def get_learner_detail(learner_id: str, session_id: str | None = None, blind: bool = False) -> dict[str, Any]:
    ds = load_datasets()
    learner = get_learner_any(learner_id)
    if not learner:
        raise HTTPException(status_code=404, detail=f"Learner '{learner_id}' not found.")
    session = get_session(session_id)
    if session and session["learner_id"] != learner_id:
        session = None
    baseline = compute_baseline_profile(learner_id)
    profile: dict[str, Any] = {
        "learner_id": learner_id,
        "display_label": f"Candidate {learner_id}" if blind else f"{learner['first_name']} ({learner_id})",
        "preferred_language": learner["preferred_language"],
        "device": learner["device"],
        "connectivity": learner["connectivity"],
        "weekly_hours_available": learner["weekly_hours_available"],
        "target_role": learner["target_role"],
        "target_role_title": ds["roles_map"][learner["target_role"]]["title"],
        "claimed_skills": learner.get("claimed_skills", []),
        "artefacts": learner.get("artefacts", []),
        "baseline": baseline,
        "claimed_vs_proven": build_claimed_vs_proven(learner_id, session),
    }
    if not blind:
        profile["first_name"] = learner["first_name"]
        profile["gender"] = learner["gender"]
        profile["college_tier"] = learner["college_tier"]
        profile["marks_percent"] = learner["marks_percent"]
    return profile


# ---------------------------------------------------------------------------
# View 1: Adaptive Assessment & Open-Answer Scorer
# ---------------------------------------------------------------------------

@app.post("/api/assess/start")
def assess_start(
    req: StartAssessRequest,
    user: dict[str, Any] | None = Depends(get_optional_user),
) -> dict[str, Any]:
    _check_assessment_rbac(req.learner_id, user)
    try:
        return start_adaptive_session(
            learner_id=req.learner_id,
            language=req.language,
            total_questions=req.total_questions,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/assess/next")
def assess_next(
    req: NextAssessRequest,
    user: dict[str, Any] | None = Depends(get_optional_user),
) -> dict[str, Any]:
    session = get_session(req.session_id)
    if session:
        _check_assessment_rbac(session["learner_id"], user)
    try:
        res = submit_adaptive_answer(
            session_id=req.session_id,
            item_id=req.item_id,
            answer=req.answer,
            seconds_taken=req.seconds_taken,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    # Persist completed adaptive quiz results into shared SQLite DB for Student & Employer portals.
    if res.get("completed"):
        ses = get_session(req.session_id)
        if ses:
            upsert_verified_skills_and_record(
                learner_id=ses["learner_id"],
                kind="adaptive_quiz",
                language=ses["language"],
                level=int(res["current_level_estimate"]),
                level_label=str(res["current_level_label"]),
                theta=float(res["theta"]),
                anti_cheat_status=str(res["anti_cheat"]["status"]),
                anti_cheat_signals=res["anti_cheat"].get("signals", []),
                skill_updates=ses.get("skill_updates", {}),
                session_id=req.session_id,
                correct_count=int(res.get("correct_count", 0)),
                total_questions=int(res["total_questions"]),
            )
    return res


@app.post("/api/assess/open")
def assess_open(
    req: OpenAssessRequest,
    user: dict[str, Any] | None = Depends(get_optional_user),
) -> dict[str, Any]:
    _check_assessment_rbac(req.learner_id, user)
    ds = load_datasets()
    if not get_learner_any(req.learner_id):
        raise HTTPException(status_code=404, detail=f"Learner '{req.learner_id}' not found.")
    if req.prompt_id not in ds["prompts_map"]:
        raise HTTPException(status_code=400, detail=f"Prompt '{req.prompt_id}' not found. Use P1, P2, or P3.")
    # Note: strictly forwards ONLY answer_text, prompt_id, language to the scorer inside engine.py.
    res = record_open_answer_in_session(
        session_id=req.session_id,
        learner_id=req.learner_id,
        prompt_id=req.prompt_id,
        answer_text=req.answer_text,
        language=req.language,
    )
    skill_updates = {
        m["skill_id"]: {
            "skill_id": m["skill_id"],
            "skill": m["skill"],
            "level": int(res["score_0_to_4"]),
            "level_label": res["level_label"],
            "theta": round(-1.1 + 0.72 * int(res["score_0_to_4"]), 3),
            "evidence_source": "open_answer",
        }
        for m in res.get("mapped_skills", [])
    }
    upsert_verified_skills_and_record(
        learner_id=req.learner_id,
        kind="open_answer",
        language=str(res["detected_language"]),
        level=int(res["score_0_to_4"]),
        level_label=str(res["level_label"]),
        theta=round(-1.1 + 0.72 * int(res["score_0_to_4"]), 3),
        anti_cheat_status=str(res["anti_cheat"]["status"]),
        anti_cheat_signals=res["anti_cheat"].get("signals", []),
        skill_updates=skill_updates,
        session_id=req.session_id,
        prompt_id=res["prompt_id"],
        reasons=res.get("reasons", []),
    )
    return res


# ---------------------------------------------------------------------------
# View 2: Gap Map & Week-by-Week Roadmap
# ---------------------------------------------------------------------------

@app.get("/api/roadmap")
def get_roadmap(
    learner_id: str = Query(...),
    role_id: str | None = Query(default=None),
    low_data: bool = Query(default=False),
    session_id: str | None = Query(default=None),
) -> dict[str, Any]:
    try:
        return build_roadmap(
            learner_id=learner_id,
            role_id=role_id,
            low_data=low_data,
            session_id=session_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/roadmap/csv")
def download_roadmap_csv(
    learner_id: str = Query(...),
    role_id: str | None = Query(default=None),
    low_data: bool = Query(default=False),
    session_id: str | None = Query(default=None),
) -> Response:
    try:
        roadmap = build_roadmap(
            learner_id=learner_id,
            role_id=role_id,
            low_data=low_data,
            session_id=session_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    csv_text = roadmap_to_csv(roadmap)
    filename = f"skillproof_roadmap_{learner_id}_{roadmap['role']['role_id']}.csv"
    return Response(
        content="\ufeff" + csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ---------------------------------------------------------------------------
# View 3: Portable Credential & Live Verifier
# ---------------------------------------------------------------------------

@app.post("/api/credential/issue")
def api_issue_credential(req: IssueCredentialRequest) -> dict[str, Any]:
    ds = load_datasets()
    learner = get_learner_any(req.learner_id)
    if not learner:
        raise HTTPException(status_code=404, detail=f"Learner '{req.learner_id}' not found.")

    session = get_session(req.session_id)
    if session and session["learner_id"] != req.learner_id:
        session = None

    role_id = req.role_id if req.role_id in ds["roles_map"] else learner["target_role"]
    role = ds["roles_map"][role_id]

    comparison = build_claimed_vs_proven(req.learner_id, session)
    proven_skills = [
        {
            "skill_id": r["skill_id"],
            "skill": r["skill"],
            "level": r["proven_level"],
            "level_label": r["proven_label"],
            "evidence_source": r["evidence_source"],
        }
        for r in comparison
        if r["proven_level"] > 0
    ]

    open_res = session.get("open_result") if session else None
    open_lvl = open_res["score_0_to_4"] if open_res else None
    # Strictly use the actual Part B open-ended assessment language; never fall back to learner home_language.
    assessment_lang = open_res["detected_language"] if open_res else None
    anti_cheat = evaluate_anti_cheat_summary(session)["status"] if session else "VERIFIED"

    cred = issue_credential(
        learner_id=req.learner_id,
        target_role_id=role_id,
        target_role_title=role["title"],
        proven_skills=proven_skills,
        open_answer_level=open_lvl,
        anti_cheat_status=anti_cheat,
        assessment_language=assessment_lang,
    )
    return {"credential": cred}


@app.post("/api/credential/verify")
def api_verify_credential(req: VerifyCredentialRequest) -> dict[str, Any]:
    return verify_credential(req.credential_json)


# ---------------------------------------------------------------------------
# View 4: Recruiter Discovery & Learner Growth
# ---------------------------------------------------------------------------

@app.get("/api/recruiter/discover")
def api_recruiter_discover(
    query_id: str | None = Query(default=None),
    skills: str | None = Query(default=None, description="Comma-separated skill IDs, e.g. S01,S05"),
    min_level: int = Query(default=1, ge=0, le=4),
    language: str | None = Query(default=None),
    blind: bool = Query(default=True),
    fresher_only: bool = Query(default=False),
    limit: int = Query(default=12, ge=1, le=50),
) -> dict[str, Any]:
    skill_list = [s.strip().upper() for s in (skills or "").split(",") if s.strip()]
    lang_clean = language.strip() if (language and language.strip() and language.strip().lower() != "all") else None
    # Blind screening is always enforced for recruiter discovery (ignores ?blind=false).
    blind = True
    return discover_learners(
        query_id=query_id or None,
        skills=skill_list,
        min_level=min_level,
        language=lang_clean,
        blind=blind,
        fresher_only=fresher_only,
        limit=limit,
    )


# ---------------------------------------------------------------------------
# View 5: Bias, Fairness & Calibration Audit
# ---------------------------------------------------------------------------

@app.get("/api/fairness/run")
def api_fairness_run() -> dict[str, Any]:
    return run_fairness_audit()


@app.get("/api/fairness/csv")
def api_fairness_csv(section: str = Query(default="all", pattern="^(all|probe|calibration)$")) -> Response:
    audit = run_fairness_audit()
    csv_text = audit_to_csv(audit, section=section)
    filename = f"skillproof_fairness_audit_{section}.csv"
    return Response(
        content="\ufeff" + csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ---------------------------------------------------------------------------
# Companion AI Assistant (LangChain + Google Gemini Free Tier + Offline Fallback)
# ---------------------------------------------------------------------------

class AskAIMessage(BaseModel):
    role: str = Field(..., pattern="^(user|assistant)$")
    content: str = Field(..., max_length=1200)


class AskAIRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000)
    language: str = Field(default="en", max_length=12)
    mode: str = Field(default="landing", max_length=32)
    history: list[AskAIMessage] = Field(default_factory=list, max_length=12)


@app.get("/api/ai/status")
def api_ai_status() -> dict[str, Any]:
    return get_ai_status()


@app.post("/api/ai/ask")
def api_ai_ask(req: AskAIRequest) -> dict[str, Any]:
    try:
        return ask_skillproof_ai(
            question=req.question,
            history=[m.model_dump() for m in req.history],
            language=req.language,
            mode=req.mode,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
