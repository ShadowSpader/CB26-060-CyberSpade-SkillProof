"""Complete Student & Employer Portal REST API (RBAC-enforced, shared SQLite DB).

Mounted cleanly onto main.py via `app.include_router(portal_router)`.
"""

from __future__ import annotations

import json
import re
import secrets
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from auth import (
    consume_password_reset,
    create_password_reset_code,
    create_session,
    get_current_user,
    hash_password,
    require_employer,
    require_student,
    revoke_session,
    verify_password,
)
from db import (
    APPLICATION_STATUSES,
    get_conn,
    get_next_student_learner_id,
    serialize_writes,
    utc_now,
)
from runtime import demo_mode
from engine import (
    LEVEL_LABELS,
    build_roadmap,
    compute_baseline_profile,
    load_datasets,
)
from fairness_audit import compute_cohort_hidden_talent

portal_router = APIRouter(prefix="/api", tags=["Portals"])

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


# ---------------------------------------------------------------------------
# Request Models
# ---------------------------------------------------------------------------

class StudentRegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=160)
    password: str = Field(..., min_length=6, max_length=128)
    college_name: str = Field(..., min_length=2, max_length=160)
    degree_branch: str = Field(..., min_length=2, max_length=140)
    year_of_study: str = Field(..., min_length=1, max_length=40)
    preferred_language: str = Field(default="English")
    connectivity: str = Field(default="stable")
    weekly_hours_available: int = Field(default=8, ge=1, le=40)
    target_role: str = Field(default="J01")


class EmployerRegisterRequest(BaseModel):
    recruiter_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=160)
    company_name: str = Field(..., min_length=2, max_length=160)
    designation: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)
    location: str = Field(default="Hybrid / India")
    company_website: str = Field(default="")


class LoginRequest(BaseModel):
    email: str
    password: str
    expected_role: str | None = Field(default=None, pattern="^(student|employer)$")


class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    email: str
    code: str
    new_password: str = Field(..., min_length=6, max_length=128)


class StudentProfileUpdateRequest(BaseModel):
    full_name: str | None = None
    college_name: str | None = None
    degree_branch: str | None = None
    year_of_study: str | None = None
    preferred_language: str | None = None
    device: str | None = None
    connectivity: str | None = None
    weekly_hours_available: int | None = Field(default=None, ge=1, le=40)
    target_role: str | None = None
    bio: str | None = None
    github_url: str | None = None
    portfolio_url: str | None = None
    projects: list[dict[str, Any]] | None = None
    certifications: list[str] | None = None
    achievements: list[str] | None = None
    self_reported_skills: list[dict[str, Any]] | None = None


class MilestoneToggleRequest(BaseModel):
    milestone_key: str = Field(..., min_length=1, max_length=200)
    completed: bool


class ApplyRequest(BaseModel):
    opportunity_id: str
    cover_note: str = Field(default="", max_length=1000)


class EmployerProfileUpdateRequest(BaseModel):
    full_name: str | None = None
    company_name: str | None = None
    designation: str | None = None
    company_website: str | None = None
    location: str | None = None


class CreateOpportunityRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    description: str = Field(..., min_length=5, max_length=2000)
    required_skills: list[dict[str, Any]] = Field(default_factory=list)
    preferred_projects: str = Field(default="", max_length=500)
    eligibility: str = Field(default="Open to all branches & college tiers", max_length=300)
    openings: int = Field(default=1, ge=1, le=500)
    deadline: str = Field(default="2027-03-31", max_length=40)


class UpdateOpportunityStatusRequest(BaseModel):
    status: str = Field(..., pattern="^(active|closed)$")


class ShortlistRequest(BaseModel):
    learner_id: str
    opportunity_id: str | None = None
    stage: str = Field(default="Shortlisted")
    notes: str = Field(default="", max_length=1000)


class CompareRequest(BaseModel):
    learner_ids: list[str] = Field(..., min_length=2, max_length=4)


class ApplicationStatusUpdateRequest(BaseModel):
    status: str
    feedback_message: str | None = Field(default=None, max_length=1200)
    rating: int | None = Field(default=None, ge=1, le=5)


class FeedbackRequest(BaseModel):
    learner_id: str
    application_id: str | None = None
    message: str = Field(..., min_length=3, max_length=1200)
    rating: int | None = Field(default=None, ge=1, le=5)
    status_context: str = Field(default="Evaluation")


# ---------------------------------------------------------------------------
# Internal Helpers
# ---------------------------------------------------------------------------

def _validate_email(email: str) -> str:
    norm = email.strip().lower()
    if not EMAIL_RE.match(norm):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    return norm


def _safe_json_loads(raw: str | None, fallback: Any) -> Any:
    try:
        return json.loads(raw) if raw else fallback
    except Exception:
        return fallback


def _build_student_view_payload(conn, user_id: str, include_private: bool = True) -> dict[str, Any]:
    ds = load_datasets()
    tax_map = ds["taxonomy_map"]
    row = conn.execute(
        """
        SELECT u.user_id, u.email, u.full_name, u.created_at, sp.*
        FROM users u
        JOIN student_profiles sp ON sp.user_id = u.user_id
        WHERE u.user_id = ?
        """,
        (user_id,),
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Student profile not found.")

    lid = row["learner_id"]
    self_skills_raw = _safe_json_loads(row["self_reported_skills_json"], [])
    projects = _safe_json_loads(row["projects_json"], [])
    certs = _safe_json_loads(row["certifications_json"], [])
    achievements = _safe_json_loads(row["achievements_json"], [])
    artefacts = _safe_json_loads(row["artefacts_json"], [])

    v_rows = conn.execute(
        "SELECT * FROM verified_skills WHERE learner_id = ? ORDER BY level DESC, skill_id ASC",
        (lid,),
    ).fetchall()
    verified_map: dict[str, dict[str, Any]] = {}
    for vr in v_rows:
        sk = vr["skill_id"]
        if sk not in tax_map:
            continue
        verified_map[sk] = {
            "skill_id": sk,
            "skill": tax_map[sk]["skill"],
            "level": int(vr["level"]),
            "level_label": vr["level_label"],
            "theta": float(vr["theta"]),
            "evidence_source": vr["evidence_source"],
            "evidence_note": vr["evidence_note"],
            "updated_at": vr["updated_at"],
        }

    # Combine self-reported vs. verified clearly
    self_map: dict[str, dict[str, Any]] = {}
    for sr in self_skills_raw:
        if isinstance(sr, dict) and sr.get("skill_id") in tax_map:
            self_map[sr["skill_id"]] = sr

    combined_skills: list[dict[str, Any]] = []
    for sid in sorted(set(self_map.keys()) | set(verified_map.keys())):
        sr = self_map.get(sid)
        vr = verified_map.get(sid)
        if vr and vr["evidence_source"] in ("adaptive_quiz", "open_answer", "past_attempts"):
            status = "Verified"
        elif vr:
            status = "Preliminary Evidence"
        else:
            status = "Self-Reported Only"
        combined_skills.append(
            {
                "skill_id": sid,
                "skill": tax_map[sid]["skill"],
                "self_reported_level": int(sr.get("self_level", 0)) if sr else None,
                "verified_level": int(vr["level"]) if vr else 0,
                "verified_label": vr["level_label"] if vr else "None",
                "evidence_source": vr["evidence_source"] if vr else "self_claim",
                "evidence_submitted": (sr.get("evidence_text") if sr else "") or (vr["evidence_note"] if vr else ""),
                "verification_status": status,
            }
        )

    # Assessment history from DB
    a_rows = conn.execute(
        "SELECT * FROM assessment_records WHERE learner_id = ? ORDER BY created_at DESC LIMIT 20",
        (lid,),
    ).fetchall()
    history = [
        {
            "record_id": ar["record_id"],
            "kind": ar["kind"],
            "language": ar["language"],
            "prompt_id": ar["prompt_id"],
            "theta": ar["theta"],
            "level": ar["level"],
            "level_label": ar["level_label"],
            "correct_count": ar["correct_count"],
            "total_questions": ar["total_questions"],
            "anti_cheat_status": ar["anti_cheat_status"],
            "reasons": _safe_json_loads(ar["reasons_json"], []),
            "skill_updates": _safe_json_loads(ar["skill_updates_json"], []),
            "created_at": ar["created_at"],
        }
        for ar in a_rows
    ]

    # Growth points from baseline + recorded live assessments
    baseline = compute_baseline_profile(lid)
    growth_series = list(baseline["growth_baseline"])
    for idx, ar in enumerate(reversed(history), start=1):
        if ar["theta"] is not None:
            growth_series.append(
                {
                    "stage": f"{'Quiz' if ar['kind']=='adaptive_quiz' else 'Open'} #{idx}",
                    "theta": float(ar["theta"]),
                    "level": int(ar["level"]),
                    "accuracy": (
                        round(ar["correct_count"] / ar["total_questions"], 2)
                        if ar["correct_count"] is not None and ar["total_questions"]
                        else None
                    ),
                }
            )
    if not growth_series:
        growth_series = [{"stage": "Profile Created", "theta": 0.0, "level": 0, "accuracy": None}]

    role_obj = ds["roles_map"].get(row["target_role"], ds["roles_map"]["J01"])
    avg_req = sum(r["min_level"] for r in role_obj["required_skills"]) / max(1, len(role_obj["required_skills"]))

    out: dict[str, Any] = {
        "user_id": row["user_id"],
        "learner_id": lid,
        "display_label": row["full_name"] if include_private else f"Candidate {lid}",
        "degree_branch": row["degree_branch"],
        "year_of_study": row["year_of_study"],
        "preferred_language": row["preferred_language"],
        "device": row["device"],
        "connectivity": row["connectivity"],
        "weekly_hours_available": int(row["weekly_hours_available"]),
        "target_role": row["target_role"],
        "target_role_title": role_obj["title"],
        "bio": row["bio"],
        "github_url": row["github_url"],
        "portfolio_url": row["portfolio_url"],
        "projects": projects,
        "certifications": certs,
        "achievements": achievements,
        "artefacts": artefacts,
        "self_reported_skills": self_skills_raw,
        "verified_skills": list(verified_map.values()),
        "skills_combined": combined_skills,
        "assessment_history": history,
        "baseline_theta": baseline["global_theta"],
        "baseline_level": baseline["global_level"],
        "baseline_accuracy": baseline["accuracy"],
        "growth_series": growth_series,
        "role_target_level": int(round(avg_req)),
        "is_mock_seed": bool(row["is_mock_seed"]),
    }

    if include_private:
        out["full_name"] = row["full_name"]
        out["email"] = row["email"]
        out["college_name"] = row["college_name"]
        out["college_tier"] = row["college_tier"]
        out["marks_percent"] = row["marks_percent"]
    return out


# ---------------------------------------------------------------------------
# Public Summary for Landing Page
# ---------------------------------------------------------------------------

@portal_router.get("/public/summary")
def public_summary() -> dict[str, Any]:
    with get_conn() as conn:
        total_learners = conn.execute("SELECT COUNT(*) FROM student_profiles").fetchone()[0]
        total_employers = conn.execute("SELECT COUNT(*) FROM employer_profiles").fetchone()[0]
        active_opps = conn.execute("SELECT COUNT(*) FROM opportunities WHERE status = 'active'").fetchone()[0]
        total_apps = conn.execute("SELECT COUNT(*) FROM applications").fetchone()[0]
    insights = compute_cohort_hidden_talent()
    return {
        "total_learners": total_learners,
        "total_employers": total_employers,
        "active_opportunities": active_opps,
        "total_applications": total_apps,
        "tier3_beating_tier1_avg": insights["tier3_beating_tier1_avg"],
        "tier3_total": insights["tier3_total"],
        "hidden_talent_count": insights["hidden_talent_count"],
        "spotlights": insights["spotlights"],
    }


# ---------------------------------------------------------------------------
# Authentication Endpoints (Salted scrypt + Server-Side SQLite Sessions)
# ---------------------------------------------------------------------------

@portal_router.post("/auth/student/register")
def register_student(req: StudentRegisterRequest) -> dict[str, Any]:
    email = _validate_email(req.email)
    now = utc_now()
    pw_hash = hash_password(req.password)
    uid = f"STU-{secrets.token_hex(4).upper()}"

    with get_conn() as conn:
        serialize_writes(conn, "register")
        dup = conn.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone()
        if dup:
            raise HTTPException(status_code=409, detail="An account with this email already exists.")
        learner_id = get_next_student_learner_id(conn)
        conn.execute(
            """
            INSERT INTO users (user_id, role, email, password_hash, full_name, created_at, updated_at)
            VALUES (?, 'student', ?, ?, ?, ?, ?)
            """,
            (uid, email, pw_hash, req.full_name.strip(), now, now),
        )
        conn.execute(
            """
            INSERT INTO student_profiles (
                user_id, learner_id, college_name, college_tier, degree_branch, year_of_study,
                preferred_language, connectivity, weekly_hours_available, target_role, is_mock_seed
            ) VALUES (?, ?, ?, 'Unrated / Custom', ?, ?, ?, ?, ?, ?, 0)
            """,
            (
                uid, learner_id, req.college_name.strip(), req.degree_branch.strip(), req.year_of_study.strip(),
                req.preferred_language, req.connectivity, req.weekly_hours_available,
                req.target_role if req.target_role in load_datasets()["roles_map"] else "J01",
            ),
        )

    token = create_session(uid, "student")
    return {
        "token": token,
        "user": {
            "user_id": uid,
            "role": "student",
            "email": email,
            "full_name": req.full_name.strip(),
            "learner_id": learner_id,
        },
    }


@portal_router.post("/auth/employer/register")
def register_employer(req: EmployerRegisterRequest) -> dict[str, Any]:
    email = _validate_email(req.email)
    now = utc_now()
    pw_hash = hash_password(req.password)
    uid = f"EMP-{secrets.token_hex(4).upper()}"

    with get_conn() as conn:
        serialize_writes(conn, "register")
        dup = conn.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone()
        if dup:
            raise HTTPException(status_code=409, detail="An account with this email already exists.")
        conn.execute(
            """
            INSERT INTO users (user_id, role, email, password_hash, full_name, created_at, updated_at)
            VALUES (?, 'employer', ?, ?, ?, ?, ?)
            """,
            (uid, email, pw_hash, req.recruiter_name.strip(), now, now),
        )
        conn.execute(
            """
            INSERT INTO employer_profiles (user_id, company_name, designation, company_website, location)
            VALUES (?, ?, ?, ?, ?)
            """,
            (uid, req.company_name.strip(), req.designation.strip(), req.company_website.strip(), req.location.strip()),
        )

    token = create_session(uid, "employer")
    return {
        "token": token,
        "user": {
            "user_id": uid,
            "role": "employer",
            "email": email,
            "full_name": req.recruiter_name.strip(),
            "company_name": req.company_name.strip(),
            "designation": req.designation.strip(),
        },
    }


@portal_router.post("/auth/login")
def login(req: LoginRequest) -> dict[str, Any]:
    email = _validate_email(req.email)
    with get_conn() as conn:
        row = conn.execute(
            """
            SELECT u.*, sp.learner_id, ep.company_name, ep.designation
            FROM users u
            LEFT JOIN student_profiles sp ON sp.user_id = u.user_id
            LEFT JOIN employer_profiles ep ON ep.user_id = u.user_id
            WHERE u.email = ?
            """,
            (email,),
        ).fetchone()
    if not row or not verify_password(req.password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if req.expected_role and row["role"] != req.expected_role:
        raise HTTPException(
            status_code=403,
            detail=f"This is a {row['role']} account. Please use the {row['role'].title()} Login tab.",
        )

    token = create_session(row["user_id"], row["role"])
    return {
        "token": token,
        "user": {
            "user_id": row["user_id"],
            "role": row["role"],
            "email": row["email"],
            "full_name": row["full_name"],
            "learner_id": row["learner_id"],
            "company_name": row["company_name"],
            "designation": row["designation"],
        },
    }


@portal_router.post("/auth/logout")
def logout(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, str]:
    revoke_session(user["token"])
    return {"status": "logged_out"}


@portal_router.get("/auth/me")
def get_me(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    with get_conn() as conn:
        ep = conn.execute("SELECT * FROM employer_profiles WHERE user_id = ?", (user["user_id"],)).fetchone()
    out = {k: v for k, v in user.items() if k != "token"}
    if ep:
        out["company_name"] = ep["company_name"]
        out["designation"] = ep["designation"]
        out["company_website"] = ep["company_website"]
        out["location"] = ep["location"]
    return {"user": out}


@portal_router.post("/auth/forgot-password")
def forgot_password(req: ForgotPasswordRequest) -> dict[str, Any]:
    email = _validate_email(req.email)
    rst = create_password_reset_code(email)
    if not rst:
        return {
            "message": "If that account exists, a reset code has been generated.",
            "demo_only": True,
            "demo_reset_code": None,
        }
    if not demo_mode():
        # Production: never reveal the reset code in the HTTP response (it would allow account takeover).
        return {
            "message": "If that account exists, a reset code has been generated.",
            "demo_only": False,
            "demo_reset_code": None,
        }
    return {
        "message": "No SMTP mail server is configured in offline mode - demo reset code shown below (valid 20 minutes).",
        "demo_only": True,
        "demo_reset_code": rst["demo_reset_code"] if demo_mode() else None,
        "expires_at": rst["expires_at"],
    }


@portal_router.post("/auth/reset-password")
def reset_password(req: ResetPasswordRequest) -> dict[str, Any]:
    email = _validate_email(req.email)
    ok = consume_password_reset(email, req.code, req.new_password)
    if not ok:
        raise HTTPException(status_code=400, detail="Invalid or expired reset code.")
    return {"status": "password_reset", "message": "Password updated. You can now log in with your new password."}


# ---------------------------------------------------------------------------
# Student Portal Endpoints (require_student)
# ---------------------------------------------------------------------------

@portal_router.get("/student/dashboard")
def student_dashboard(user: dict[str, Any] = Depends(require_student)) -> dict[str, Any]:
    with get_conn() as conn:
        profile = _build_student_view_payload(conn, user["user_id"], include_private=True)
        milestones = [
            r["milestone_key"]
            for r in conn.execute(
                "SELECT milestone_key FROM completed_milestones WHERE user_id = ?", (user["user_id"],)
            ).fetchall()
        ]
        app_rows = conn.execute(
            """
            SELECT a.*, o.title, o.company_name, o.deadline
            FROM applications a
            JOIN opportunities o ON o.opportunity_id = a.opportunity_id
            WHERE a.student_user_id = ?
            ORDER BY a.updated_at DESC
            """,
            (user["user_id"],),
        ).fetchall()
        applications = [dict(r) for r in app_rows]

        fb_rows = conn.execute(
            """
            SELECT * FROM employer_feedback
            WHERE learner_id = ?
            ORDER BY created_at DESC
            """,
            (profile["learner_id"],),
        ).fetchall()
        feedback = [dict(r) for r in fb_rows]

    roadmap = build_roadmap(profile["learner_id"], role_id=profile["target_role"], low_data=False)
    return {
        "profile": profile,
        "roadmap": roadmap,
        "completed_milestones": milestones,
        "applications": applications,
        "feedback": feedback,
        "application_statuses": list(APPLICATION_STATUSES),
    }


@portal_router.put("/student/profile")
def update_student_profile(
    req: StudentProfileUpdateRequest,
    user: dict[str, Any] = Depends(require_student),
) -> dict[str, Any]:
    """Updates student-owned profile & self-reported skills. Cannot modify verified_skills or assessments."""
    now = utc_now()
    tax_map = load_datasets()["taxonomy_map"]
    roles_map = load_datasets()["roles_map"]

    with get_conn() as conn:
        if req.full_name is not None and req.full_name.strip():
            conn.execute("UPDATE users SET full_name = ?, updated_at = ? WHERE user_id = ?", (req.full_name.strip(), now, user["user_id"]))

        row = conn.execute("SELECT * FROM student_profiles WHERE user_id = ?", (user["user_id"],)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Student profile not found.")

        projects_json = row["projects_json"]
        artefacts_json = row["artefacts_json"]
        if req.projects is not None:
            clean_projects = [
                {
                    "title": str(p.get("title", "")).strip()[:160],
                    "description": str(p.get("description", "")).strip()[:600],
                    "url": str(p.get("url", "")).strip()[:300],
                }
                for p in req.projects
                if str(p.get("title", "")).strip()
            ]
            projects_json = json.dumps(clean_projects, ensure_ascii=False)
            artefacts_json = json.dumps([p["title"] for p in clean_projects], ensure_ascii=False)

        self_skills_json = row["self_reported_skills_json"]
        if req.self_reported_skills is not None:
            clean_self = [
                {
                    "skill_id": str(s["skill_id"]).strip().upper(),
                    "self_level": max(0, min(4, int(s.get("self_level", 1)))),
                    "evidence_text": str(s.get("evidence_text", "")).strip()[:300],
                }
                for s in req.self_reported_skills
                if str(s.get("skill_id", "")).strip().upper() in tax_map
            ]
            self_skills_json = json.dumps(clean_self, ensure_ascii=False)

        target_role = req.target_role if (req.target_role and req.target_role in roles_map) else row["target_role"]
        conn.execute(
            """
            UPDATE student_profiles SET
                college_name = ?, degree_branch = ?, year_of_study = ?,
                preferred_language = ?, device = ?, connectivity = ?,
                weekly_hours_available = ?, target_role = ?, bio = ?,
                github_url = ?, portfolio_url = ?, projects_json = ?,
                certifications_json = ?, achievements_json = ?,
                self_reported_skills_json = ?, artefacts_json = ?
            WHERE user_id = ?
            """,
            (
                req.college_name.strip() if req.college_name is not None else row["college_name"],
                req.degree_branch.strip() if req.degree_branch is not None else row["degree_branch"],
                req.year_of_study.strip() if req.year_of_study is not None else row["year_of_study"],
                req.preferred_language if req.preferred_language is not None else row["preferred_language"],
                req.device if req.device is not None else row["device"],
                req.connectivity if req.connectivity is not None else row["connectivity"],
                int(req.weekly_hours_available) if req.weekly_hours_available is not None else row["weekly_hours_available"],
                target_role,
                req.bio.strip() if req.bio is not None else row["bio"],
                req.github_url.strip() if req.github_url is not None else row["github_url"],
                req.portfolio_url.strip() if req.portfolio_url is not None else row["portfolio_url"],
                projects_json,
                json.dumps([c.strip() for c in req.certifications if c.strip()], ensure_ascii=False) if req.certifications is not None else row["certifications_json"],
                json.dumps([a.strip() for a in req.achievements if a.strip()], ensure_ascii=False) if req.achievements is not None else row["achievements_json"],
                self_skills_json,
                artefacts_json,
                user["user_id"],
            ),
        )
        updated = _build_student_view_payload(conn, user["user_id"], include_private=True)
    return {"profile": updated, "message": "Profile updated. Verified skills stay protected and update only via assessments."}


@portal_router.post("/student/milestones/toggle")
def toggle_milestone(req: MilestoneToggleRequest, user: dict[str, Any] = Depends(require_student)) -> dict[str, Any]:
    with get_conn() as conn:
        if req.completed:
            conn.execute(
                "INSERT INTO completed_milestones (user_id, milestone_key, completed_at) VALUES (?, ?, ?) "
                "ON CONFLICT (user_id, milestone_key) DO UPDATE SET completed_at = excluded.completed_at",
                (user["user_id"], req.milestone_key, utc_now()),
            )
        else:
            conn.execute(
                "DELETE FROM completed_milestones WHERE user_id = ? AND milestone_key = ?",
                (user["user_id"], req.milestone_key),
            )
        all_keys = [
            r["milestone_key"]
            for r in conn.execute("SELECT milestone_key FROM completed_milestones WHERE user_id = ?", (user["user_id"],)).fetchall()
        ]
    return {"completed_milestones": all_keys}


@portal_router.get("/student/opportunities")
def student_opportunities(user: dict[str, Any] = Depends(require_student)) -> dict[str, Any]:
    tax_map = load_datasets()["taxonomy_map"]
    with get_conn() as conn:
        sp = conn.execute("SELECT learner_id FROM student_profiles WHERE user_id = ?", (user["user_id"],)).fetchone()
        lid = sp["learner_id"]
        v_map = {
            r["skill_id"]: int(r["level"])
            for r in conn.execute("SELECT skill_id, level FROM verified_skills WHERE learner_id = ?", (lid,)).fetchall()
        }
        applied_map = {
            r["opportunity_id"]: r["status"]
            for r in conn.execute("SELECT opportunity_id, status FROM applications WHERE student_user_id = ?", (user["user_id"],)).fetchall()
        }
        rows = conn.execute(
            "SELECT * FROM opportunities WHERE status = 'active' ORDER BY created_at DESC"
        ).fetchall()

    items = []
    for r in rows:
        req_skills = _safe_json_loads(r["required_skills_json"], [])
        enriched_reqs = []
        met = 0
        for rs in req_skills:
            sid = rs.get("skill_id")
            ml = int(rs.get("min_level", 1))
            pl = v_map.get(sid, 0)
            if pl >= ml:
                met += 1
            enriched_reqs.append(
                {
                    "skill_id": sid,
                    "skill": tax_map.get(sid, {}).get("skill", sid),
                    "min_level": ml,
                    "your_verified_level": pl,
                    "met": pl >= ml,
                }
            )
        items.append(
            {
                "opportunity_id": r["opportunity_id"],
                "company_name": r["company_name"],
                "title": r["title"],
                "description": r["description"],
                "required_skills": enriched_reqs,
                "preferred_projects": r["preferred_projects"],
                "eligibility": r["eligibility"],
                "openings": int(r["openings"]),
                "deadline": r["deadline"],
                "match_pct": round((met / max(1, len(enriched_reqs))) * 100) if enriched_reqs else 100,
                "applied": r["opportunity_id"] in applied_map,
                "application_status": applied_map.get(r["opportunity_id"]),
            }
        )
    return {"opportunities": items}


@portal_router.post("/student/apply")
def student_apply(req: ApplyRequest, user: dict[str, Any] = Depends(require_student)) -> dict[str, Any]:
    now = utc_now()
    app_id = f"APP-{secrets.token_hex(4).upper()}"
    with get_conn() as conn:
        opp = conn.execute("SELECT * FROM opportunities WHERE opportunity_id = ?", (req.opportunity_id,)).fetchone()
        if not opp or opp["status"] != "active":
            raise HTTPException(status_code=404, detail="Opportunity not found or closed.")
        sp = conn.execute("SELECT learner_id FROM student_profiles WHERE user_id = ?", (user["user_id"],)).fetchone()
        dup = conn.execute(
            "SELECT 1 FROM applications WHERE opportunity_id = ? AND student_user_id = ?",
            (req.opportunity_id, user["user_id"]),
        ).fetchone()
        if dup:
            raise HTTPException(status_code=409, detail="You have already applied to this opportunity.")
        conn.execute(
            """
            INSERT INTO applications (
                application_id, opportunity_id, student_user_id, learner_id,
                cover_note, status, applied_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, 'Applied', ?, ?)
            """,
            (app_id, req.opportunity_id, user["user_id"], sp["learner_id"], req.cover_note.strip(), now, now),
        )
    return {"application_id": app_id, "status": "Applied", "message": f"Applied to {opp['title']} at {opp['company_name']}!"}


@portal_router.get("/student/applications")
def student_applications(user: dict[str, Any] = Depends(require_student)) -> dict[str, Any]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT a.*, o.title, o.company_name, o.deadline
            FROM applications a
            JOIN opportunities o ON o.opportunity_id = a.opportunity_id
            WHERE a.student_user_id = ?
            ORDER BY a.updated_at DESC
            """,
            (user["user_id"],),
        ).fetchall()
    return {"applications": [dict(r) for r in rows]}


@portal_router.get("/student/feedback")
def student_feedback(user: dict[str, Any] = Depends(require_student)) -> dict[str, Any]:
    with get_conn() as conn:
        sp = conn.execute("SELECT learner_id FROM student_profiles WHERE user_id = ?", (user["user_id"],)).fetchone()
        rows = conn.execute(
            "SELECT * FROM employer_feedback WHERE learner_id = ? ORDER BY created_at DESC",
            (sp["learner_id"],),
        ).fetchall()
    return {"feedback": [dict(r) for r in rows]}


# ---------------------------------------------------------------------------
# Employer / Recruiter Portal Endpoints (require_employer)
# ---------------------------------------------------------------------------

@portal_router.get("/employer/overview")
def employer_overview(user: dict[str, Any] = Depends(require_employer)) -> dict[str, Any]:
    with get_conn() as conn:
        total_learners = conn.execute("SELECT COUNT(*) FROM student_profiles").fetchone()[0]
        active_opps = conn.execute(
            "SELECT COUNT(*) FROM opportunities WHERE employer_user_id = ? AND status = 'active'",
            (user["user_id"],),
        ).fetchone()[0]
        apps_received = conn.execute(
            """
            SELECT COUNT(*) FROM applications a
            JOIN opportunities o ON o.opportunity_id = a.opportunity_id
            WHERE o.employer_user_id = ?
            """,
            (user["user_id"],),
        ).fetchone()[0]
        shortlisted = conn.execute(
            "SELECT COUNT(*) FROM shortlists WHERE employer_user_id = ?",
            (user["user_id"],),
        ).fetchone()[0]
        pending_eval = conn.execute(
            """
            SELECT COUNT(*) FROM applications a
            JOIN opportunities o ON o.opportunity_id = a.opportunity_id
            WHERE o.employer_user_id = ? AND a.status IN ('Applied', 'Under review')
            """,
            (user["user_id"],),
        ).fetchone()[0]
        ep = conn.execute("SELECT * FROM employer_profiles WHERE user_id = ?", (user["user_id"],)).fetchone()
        recent_rows = conn.execute(
            """
            SELECT a.*, o.title AS opp_title, u.full_name AS student_name
            FROM applications a
            JOIN opportunities o ON o.opportunity_id = a.opportunity_id
            JOIN users u ON u.user_id = a.student_user_id
            WHERE o.employer_user_id = ?
            ORDER BY a.updated_at DESC LIMIT 8
            """,
            (user["user_id"],),
        ).fetchall()

    return {
        "employer": {
            "user_id": user["user_id"],
            "full_name": user["full_name"],
            "email": user["email"],
            "company_name": ep["company_name"] if ep else "",
            "designation": ep["designation"] if ep else "",
            "company_website": ep["company_website"] if ep else "",
            "location": ep["location"] if ep else "",
        },
        "kpis": {
            "total_learners": total_learners,
            "active_opportunities": active_opps,
            "applications_received": apps_received,
            "shortlisted_candidates": shortlisted,
            "pending_evaluations": pending_eval,
        },
        "recent_applications": [dict(r) for r in recent_rows],
    }


@portal_router.put("/employer/profile")
def update_employer_profile(
    req: EmployerProfileUpdateRequest,
    user: dict[str, Any] = Depends(require_employer),
) -> dict[str, Any]:
    now = utc_now()
    with get_conn() as conn:
        if req.full_name is not None and req.full_name.strip():
            conn.execute("UPDATE users SET full_name = ?, updated_at = ? WHERE user_id = ?", (req.full_name.strip(), now, user["user_id"]))
        ep = conn.execute("SELECT * FROM employer_profiles WHERE user_id = ?", (user["user_id"],)).fetchone()
        company = req.company_name.strip() if req.company_name is not None else ep["company_name"]
        conn.execute(
            """
            UPDATE employer_profiles SET company_name = ?, designation = ?, company_website = ?, location = ?
            WHERE user_id = ?
            """,
            (
                company,
                req.designation.strip() if req.designation is not None else ep["designation"],
                req.company_website.strip() if req.company_website is not None else ep["company_website"],
                req.location.strip() if req.location is not None else ep["location"],
                user["user_id"],
            ),
        )
        conn.execute("UPDATE opportunities SET company_name = ? WHERE employer_user_id = ?", (company, user["user_id"]))
    return {"status": "updated", "company_name": company}


@portal_router.get("/employer/opportunities")
def employer_list_opportunities(user: dict[str, Any] = Depends(require_employer)) -> dict[str, Any]:
    tax_map = load_datasets()["taxonomy_map"]
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT o.*, (SELECT COUNT(*) FROM applications a WHERE a.opportunity_id = o.opportunity_id) AS application_count
            FROM opportunities o
            WHERE o.employer_user_id = ?
            ORDER BY o.created_at DESC
            """,
            (user["user_id"],),
        ).fetchall()
    out = []
    for r in rows:
        reqs = _safe_json_loads(r["required_skills_json"], [])
        out.append(
            {
                **dict(r),
                "required_skills": [
                    {**rs, "skill": tax_map.get(rs.get("skill_id"), {}).get("skill", rs.get("skill_id"))}
                    for rs in reqs
                ],
            }
        )
    return {"opportunities": out}


@portal_router.post("/employer/opportunities")
def employer_create_opportunity(
    req: CreateOpportunityRequest,
    user: dict[str, Any] = Depends(require_employer),
) -> dict[str, Any]:
    tax_map = load_datasets()["taxonomy_map"]
    clean_reqs = [
        {"skill_id": str(s["skill_id"]).strip().upper(), "min_level": max(1, min(4, int(s.get("min_level", 2))))}
        for s in req.required_skills
        if str(s.get("skill_id", "")).strip().upper() in tax_map
    ]
    opp_id = f"OPP-{secrets.token_hex(3).upper()}"
    now = utc_now()
    with get_conn() as conn:
        ep = conn.execute("SELECT company_name FROM employer_profiles WHERE user_id = ?", (user["user_id"],)).fetchone()
        company = ep["company_name"] if ep else "Employer"
        conn.execute(
            """
            INSERT INTO opportunities (
                opportunity_id, employer_user_id, company_name, title, description,
                required_skills_json, preferred_projects, eligibility, openings, deadline, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
            """,
            (
                opp_id, user["user_id"], company, req.title.strip(), req.description.strip(),
                json.dumps(clean_reqs), req.preferred_projects.strip(), req.eligibility.strip(),
                int(req.openings), req.deadline.strip(), now,
            ),
        )
    return {"opportunity_id": opp_id, "status": "active", "message": "Opportunity published to Student Portal!"}


@portal_router.patch("/employer/opportunities/{opp_id}")
def employer_update_opportunity_status(
    opp_id: str,
    req: UpdateOpportunityStatusRequest,
    user: dict[str, Any] = Depends(require_employer),
) -> dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute("SELECT employer_user_id FROM opportunities WHERE opportunity_id = ?", (opp_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Opportunity not found.")
        if row["employer_user_id"] != user["user_id"]:
            raise HTTPException(status_code=403, detail="You can only update your own opportunities.")
        conn.execute("UPDATE opportunities SET status = ? WHERE opportunity_id = ?", (req.status, opp_id))
    return {"opportunity_id": opp_id, "status": req.status}


@portal_router.get("/employer/students")
def employer_discover_students(
    search: str = Query(default=""),
    skills: str = Query(default=""),
    min_level: int = Query(default=0, ge=0, le=4),
    has_projects: bool = Query(default=False),
    language: str = Query(default="all"),
    blind: bool = Query(default=True),
    limit: int = Query(default=40, ge=1, le=150),
    user: dict[str, Any] = Depends(require_employer),
) -> dict[str, Any]:
    tax_map = load_datasets()["taxonomy_map"]
    roles_map = load_datasets()["roles_map"]
    skill_list = [s.strip().upper() for s in skills.split(",") if s.strip() and s.strip().upper() in tax_map]
    q = search.strip().lower()
    lang_filter = language.strip() if language and language.strip().lower() != "all" else None

    with get_conn() as conn:
        shortlisted_ids = {
            r["learner_id"]
            for r in conn.execute("SELECT learner_id FROM shortlists WHERE employer_user_id = ?", (user["user_id"],)).fetchall()
        }
        rows = conn.execute(
            """
            SELECT u.user_id, u.full_name, sp.*
            FROM student_profiles sp
            JOIN users u ON u.user_id = sp.user_id
            ORDER BY sp.is_mock_seed ASC, sp.learner_id ASC
            """
        ).fetchall()
        vs_rows = conn.execute("SELECT * FROM verified_skills").fetchall()
        assess_counts = {
            r["learner_id"]: int(r["cnt"])
            for r in conn.execute("SELECT learner_id, COUNT(*) AS cnt FROM assessment_records GROUP BY learner_id").fetchall()
        }

    vs_by_learner: dict[str, dict[str, dict[str, Any]]] = {}
    for vr in vs_rows:
        vs_by_learner.setdefault(vr["learner_id"], {})[vr["skill_id"]] = {
            "skill_id": vr["skill_id"],
            "skill": tax_map.get(vr["skill_id"], {}).get("skill", vr["skill_id"]),
            "level": int(vr["level"]),
            "level_label": vr["level_label"],
            "evidence_source": vr["evidence_source"],
        }

    results: list[dict[str, Any]] = []
    for r in rows:
        lid = r["learner_id"]
        if lang_filter and r["preferred_language"] != lang_filter:
            continue
        projects = _safe_json_loads(r["projects_json"], [])
        artefacts = _safe_json_loads(r["artefacts_json"], [])
        if has_projects and not projects and not any("no projects" not in a.lower() for a in artefacts):
            continue

        vmap = vs_by_learner.get(lid, {})
        self_skills = _safe_json_loads(r["self_reported_skills_json"], [])

        if skill_list:
            meets = [vmap.get(s, {}).get("level", 0) >= max(1, min_level) for s in skill_list]
            if not any(meets):
                continue

        if q:
            haystack = " ".join(
                [
                    lid.lower(),
                    "" if blind else r["full_name"].lower(),
                    " ".join(s.get("skill", "").lower() + " " + s.get("skill_id", "").lower() for s in vmap.values()),
                    " ".join(p.get("title", "").lower() for p in projects),
                    " ".join(a.lower() for a in artefacts),
                ]
            )
            if q not in haystack:
                continue

        # Score relevance
        score = 0.0
        for s in skill_list:
            lvl = vmap.get(s, {}).get("level", 0)
            score += (2.0 + 0.5 * lvl) if lvl >= max(1, min_level) else 0.4 * lvl
        if not skill_list:
            score += sum(v["level"] for v in sorted(vmap.values(), key=lambda x: -x["level"])[:4]) * 0.6
        if projects:
            score += 0.6
        if assess_counts.get(lid, 0) > 0:
            score += 1.2

        top_verified = sorted(vmap.values(), key=lambda x: (-x["level"], x["skill_id"]))[:6]
        item: dict[str, Any] = {
            "learner_id": lid,
            "user_id": r["user_id"],
            "display_label": f"Candidate {lid}" if blind else f"{r['full_name']} ({lid})",
            "preferred_language": r["preferred_language"],
            "target_role": r["target_role"],
            "target_role_title": roles_map.get(r["target_role"], {}).get("title", r["target_role"]),
            "connectivity": r["connectivity"],
            "project_count": len(projects),
            "projects_preview": [p.get("title", "") for p in projects[:2]],
            "top_verified_skills": top_verified,
            "self_reported_count": len(self_skills),
            "assessment_count": assess_counts.get(lid, 0),
            "match_score": round(score, 2),
            "is_shortlisted": lid in shortlisted_ids,
            "is_registered": not bool(r["is_mock_seed"]),
            "blind_mode": blind,
        }
        if not blind:
            item["full_name"] = r["full_name"]
            item["college_name"] = r["college_name"]
            item["college_tier"] = r["college_tier"]
            item["marks_percent"] = r["marks_percent"]
            item["degree_branch"] = r["degree_branch"]
        results.append(item)

    results.sort(key=lambda x: (-int(x["is_registered"]), -x["match_score"], x["learner_id"]))
    return {"total": len(results), "blind": blind, "students": results[:limit]}


@portal_router.get("/employer/students/{learner_id}")
def employer_candidate_profile(
    learner_id: str,
    blind: bool = Query(default=True),
    user: dict[str, Any] = Depends(require_employer),
) -> dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute("SELECT user_id FROM student_profiles WHERE learner_id = ?", (learner_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Candidate '{learner_id}' not found.")
        profile = _build_student_view_payload(conn, row["user_id"], include_private=not blind)
        shortlist_row = conn.execute(
            "SELECT * FROM shortlists WHERE employer_user_id = ? AND learner_id = ? ORDER BY updated_at DESC LIMIT 1",
            (user["user_id"], learner_id),
        ).fetchone()
        apps = [
            dict(a)
            for a in conn.execute(
                """
                SELECT a.*, o.title AS opp_title
                FROM applications a
                JOIN opportunities o ON o.opportunity_id = a.opportunity_id
                WHERE a.learner_id = ? AND o.employer_user_id = ?
                """,
                (learner_id, user["user_id"]),
            ).fetchall()
        ]
    profile["blind_mode"] = blind
    profile["shortlist_entry"] = dict(shortlist_row) if shortlist_row else None
    profile["employer_applications"] = apps
    return {"candidate": profile}


@portal_router.get("/employer/shortlist")
def employer_get_shortlist(
    blind: bool = Query(default=True),
    user: dict[str, Any] = Depends(require_employer),
) -> dict[str, Any]:
    tax_map = load_datasets()["taxonomy_map"]
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT s.*, o.title AS opp_title,
                   u.full_name, sp.college_name, sp.college_tier, sp.marks_percent,
                   (SELECT MAX(applied_at) FROM applications a WHERE a.learner_id = s.learner_id AND a.opportunity_id = s.opportunity_id) AS application_date,
                   (SELECT application_id FROM applications a WHERE a.learner_id = s.learner_id AND a.opportunity_id = s.opportunity_id LIMIT 1) AS application_id
            FROM shortlists s
            LEFT JOIN opportunities o ON o.opportunity_id = s.opportunity_id
            LEFT JOIN student_profiles sp ON sp.learner_id = s.learner_id
            LEFT JOIN users u ON u.user_id = sp.user_id
            WHERE s.employer_user_id = ?
            ORDER BY s.updated_at DESC
            """,
            (user["user_id"],),
        ).fetchall()
        items = []
        for r in rows:
            lid = r["learner_id"]
            vs = [
                {"skill_id": vr["skill_id"], "skill": tax_map.get(vr["skill_id"], {}).get("skill", vr["skill_id"]), "level": int(vr["level"]), "evidence_source": vr["evidence_source"]}
                for vr in conn.execute("SELECT * FROM verified_skills WHERE learner_id = ? ORDER BY level DESC LIMIT 5", (lid,)).fetchall()
            ]
            latest_assess = conn.execute(
                "SELECT level, level_label, theta, anti_cheat_status FROM assessment_records WHERE learner_id = ? ORDER BY created_at DESC LIMIT 1",
                (lid,),
            ).fetchone()
            base = compute_baseline_profile(lid)
            entry = {
                "shortlist_id": r["shortlist_id"],
                "learner_id": lid,
                "display_label": f"Candidate {lid}" if blind else f"{r['full_name'] or lid} ({lid})",
                "opportunity_id": r["opportunity_id"],
                "opportunity_title": r["opp_title"] or "General Talent Pool",
                "application_id": r["application_id"],
                "application_date": r["application_date"] or r["created_at"],
                "stage": r["stage"],
                "notes": r["notes"],
                "relevant_skills": vs,
                "assessment_score": (
                    f"L{latest_assess['level']} ({latest_assess['level_label']})"
                    if latest_assess
                    else f"Baseline L{base['global_level']} ({int(base['accuracy']*100)}%)"
                ),
                "evidence_status": (
                    latest_assess["anti_cheat_status"]
                    if latest_assess
                    else ("Observed Tasks" if base["attempts_count"] > 0 else "Pending Assessment")
                ),
                "blind_mode": blind,
            }
            if not blind:
                entry["college_tier"] = r["college_tier"]
                entry["marks_percent"] = r["marks_percent"]
            items.append(entry)
    return {"shortlist": items, "blind": blind}


@portal_router.post("/employer/shortlist")
def employer_add_shortlist(
    req: ShortlistRequest,
    user: dict[str, Any] = Depends(require_employer),
) -> dict[str, Any]:
    if req.stage not in APPLICATION_STATUSES:
        raise HTTPException(status_code=400, detail=f"Invalid stage. Use one of: {', '.join(APPLICATION_STATUSES)}")
    now = utc_now()
    opp_key = req.opportunity_id or "__general__"
    shl_id = f"SHL-{secrets.token_hex(4).upper()}"
    with get_conn() as conn:
        sp = conn.execute("SELECT user_id FROM student_profiles WHERE learner_id = ?", (req.learner_id,)).fetchone()
        if not sp:
            raise HTTPException(status_code=404, detail="Student not found.")
        dup = conn.execute(
            "SELECT shortlist_id FROM shortlists WHERE employer_user_id = ? AND learner_id = ? AND opportunity_key = ?",
            (user["user_id"], req.learner_id, opp_key),
        ).fetchone()
        if dup:
            raise HTTPException(status_code=409, detail="Candidate is already shortlisted for this role.")
        conn.execute(
            """
            INSERT INTO shortlists (
                shortlist_id, employer_user_id, opportunity_id, opportunity_key,
                student_user_id, learner_id, stage, notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (shl_id, user["user_id"], req.opportunity_id, opp_key, sp["user_id"], req.learner_id, req.stage, req.notes.strip(), now, now),
        )
    return {"shortlist_id": shl_id, "stage": req.stage, "message": f"Added {req.learner_id} to shortlist."}


@portal_router.delete("/employer/shortlist/{shortlist_id}")
def employer_remove_shortlist(
    shortlist_id: str,
    user: dict[str, Any] = Depends(require_employer),
) -> dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute("SELECT employer_user_id FROM shortlists WHERE shortlist_id = ?", (shortlist_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Shortlist entry not found.")
        if row["employer_user_id"] != user["user_id"]:
            raise HTTPException(status_code=403, detail="Cannot remove another employer's shortlist entry.")
        conn.execute("DELETE FROM shortlists WHERE shortlist_id = ?", (shortlist_id,))
    return {"status": "removed", "shortlist_id": shortlist_id}


@portal_router.post("/employer/compare")
def employer_compare_candidates(
    req: CompareRequest,
    blind: bool = Query(default=True),
    user: dict[str, Any] = Depends(require_employer),
) -> dict[str, Any]:
    _ = user
    candidates = []
    skill_ids: set[str] = set()
    with get_conn() as conn:
        for lid in req.learner_ids:
            row = conn.execute("SELECT user_id FROM student_profiles WHERE learner_id = ?", (lid,)).fetchone()
            if not row:
                continue
            p = _build_student_view_payload(conn, row["user_id"], include_private=not blind)
            candidates.append(p)
            for s in p["verified_skills"]:
                skill_ids.add(s["skill_id"])
    tax_map = load_datasets()["taxonomy_map"]
    skills_matrix = [
        {"skill_id": sid, "skill": tax_map[sid]["skill"]}
        for sid in sorted(skill_ids)
        if sid in tax_map
    ]
    return {"candidates": candidates, "skills_matrix": skills_matrix, "blind": blind}


@portal_router.get("/employer/applications")
def employer_applications(
    blind: bool = Query(default=True),
    user: dict[str, Any] = Depends(require_employer),
) -> dict[str, Any]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT a.*, o.title AS opp_title, o.company_name,
                   u.full_name, sp.college_tier, sp.marks_percent
            FROM applications a
            JOIN opportunities o ON o.opportunity_id = a.opportunity_id
            JOIN users u ON u.user_id = a.student_user_id
            JOIN student_profiles sp ON sp.user_id = a.student_user_id
            WHERE o.employer_user_id = ?
            ORDER BY a.updated_at DESC
            """,
            (user["user_id"],),
        ).fetchall()
    out = []
    for r in rows:
        d = {
            "application_id": r["application_id"],
            "opportunity_id": r["opportunity_id"],
            "opp_title": r["opp_title"],
            "learner_id": r["learner_id"],
            "display_label": f"Candidate {r['learner_id']}" if blind else f"{r['full_name']} ({r['learner_id']})",
            "cover_note": r["cover_note"],
            "status": r["status"],
            "applied_at": r["applied_at"],
            "updated_at": r["updated_at"],
            "blind_mode": blind,
        }
        if not blind:
            d["college_tier"] = r["college_tier"]
            d["marks_percent"] = r["marks_percent"]
        out.append(d)
    return {"applications": out, "statuses": list(APPLICATION_STATUSES), "blind": blind}


@portal_router.patch("/employer/applications/{application_id}/status")
def employer_update_application_status(
    application_id: str,
    req: ApplicationStatusUpdateRequest,
    user: dict[str, Any] = Depends(require_employer),
) -> dict[str, Any]:
    if req.status not in APPLICATION_STATUSES:
        raise HTTPException(status_code=400, detail=f"Invalid status. Use one of: {', '.join(APPLICATION_STATUSES)}")
    now = utc_now()
    with get_conn() as conn:
        row = conn.execute(
            """
            SELECT a.*, o.employer_user_id, o.company_name
            FROM applications a
            JOIN opportunities o ON o.opportunity_id = a.opportunity_id
            WHERE a.application_id = ?
            """,
            (application_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Application not found.")
        if row["employer_user_id"] != user["user_id"]:
            raise HTTPException(status_code=403, detail="Cannot modify another employer's applications.")

        conn.execute(
            "UPDATE applications SET status = ?, updated_at = ? WHERE application_id = ?",
            (req.status, now, application_id),
        )
        # Sync shortlist stage automatically
        if req.status == "Shortlisted":
            shl_id = f"SHL-{secrets.token_hex(4).upper()}"
            conn.execute(
                """
                INSERT INTO shortlists (
                    shortlist_id, employer_user_id, opportunity_id, opportunity_key,
                    student_user_id, learner_id, stage, notes, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?)
                ON CONFLICT(employer_user_id, learner_id, opportunity_key) DO UPDATE SET
                    stage = excluded.stage, updated_at = excluded.updated_at
                """,
                (shl_id, user["user_id"], row["opportunity_id"], row["opportunity_id"], row["student_user_id"], row["learner_id"], req.status, now, now),
            )
        else:
            conn.execute(
                "UPDATE shortlists SET stage = ?, updated_at = ? WHERE employer_user_id = ? AND learner_id = ? AND opportunity_id = ?",
                (req.status, now, user["user_id"], row["learner_id"], row["opportunity_id"]),
            )

        if req.feedback_message and req.feedback_message.strip():
            fb_id = f"FDB-{secrets.token_hex(4).upper()}"
            conn.execute(
                """
                INSERT INTO employer_feedback (
                    feedback_id, employer_user_id, application_id, learner_id,
                    company_name, status_context, rating, message, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (fb_id, user["user_id"], application_id, row["learner_id"], row["company_name"], req.status, req.rating, req.feedback_message.strip(), now),
            )
    return {"application_id": application_id, "status": req.status, "message": "Status updated - student portal synced."}


@portal_router.post("/employer/feedback")
def employer_send_feedback(
    req: FeedbackRequest,
    user: dict[str, Any] = Depends(require_employer),
) -> dict[str, Any]:
    now = utc_now()
    fb_id = f"FDB-{secrets.token_hex(4).upper()}"
    with get_conn() as conn:
        sp = conn.execute("SELECT 1 FROM student_profiles WHERE learner_id = ?", (req.learner_id,)).fetchone()
        if not sp:
            raise HTTPException(status_code=404, detail="Student not found.")
        ep = conn.execute("SELECT company_name FROM employer_profiles WHERE user_id = ?", (user["user_id"],)).fetchone()
        conn.execute(
            """
            INSERT INTO employer_feedback (
                feedback_id, employer_user_id, application_id, learner_id,
                company_name, status_context, rating, message, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (fb_id, user["user_id"], req.application_id, req.learner_id, ep["company_name"] if ep else "", req.status_context, req.rating, req.message.strip(), now),
        )
    return {"feedback_id": fb_id, "message": "Feedback delivered to student's Feedback inbox."}
