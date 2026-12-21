"""Shared database layer for SkillProof Student & Employer Portals (SQLite locally, PostgreSQL in production).

Backend selection: if DATABASE_URL is set the app uses PostgreSQL (Neon / Supabase) through psycopg 3;
otherwise it uses SQLite (./skillproof.db, or /tmp/skillproof.db on Vercel when no DATABASE_URL is set).
All application SQL is written once, in a portable dialect with `?` placeholders; the PostgreSQL
connection wrapper below translates the few SQLite-isms at the boundary.


Single source of truth connecting:
- Users (role: 'student' | 'employer') & hashed auth sessions / password resets
- Student profiles (seeded from all 120 learners in learners/learners.json + new signups U001+)
- Employer profiles (seeded demo recruiters + new signups)
- Assessment records & verified skills (written strictly by assessment routes)
- Roadmap completed milestones
- Employer opportunities, student applications, shortlists, and employer feedback
"""

from __future__ import annotations

import hashlib
import json
import re
import secrets
import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterator

from runtime import ON_VERCEL, database_url, sqlite_path, use_postgres

BASE_DIR = Path(__file__).resolve().parent
# Local: ./skillproof.db. Vercel: /tmp/skillproof.db (the project dir is read-only there and /tmp is
# EPHEMERAL and per-instance, so this is a stop-gap only; use DATABASE_URL/PostgreSQL for persistence).
DB_PATH = sqlite_path()
_DB_LOCK = threading.RLock()
_READY_LOCK = threading.Lock()
_READY_FOR: str | None = None

APPLICATION_STATUSES = (
    "Applied",
    "Under review",
    "Shortlisted",
    "Interview stage",
    "Selected",
    "Not selected",
)


def utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def hash_password_raw(password: str) -> str:
    """Memory-hard stdlib scrypt password hashing with random 16-byte salt."""
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return f"scrypt${salt.hex()}${derived.hex()}"


def ensure_db_ready() -> None:
    """Create the schema and seed data once per process (and once per DB target).

    Called lazily on the first API request instead of at import/startup, so a database problem
    can never crash the whole serverless function at cold start.
    """
    global _READY_FOR
    target = "postgres" if use_postgres() else str(DB_PATH)
    if _READY_FOR == target:
        return
    with _READY_LOCK:
        if _READY_FOR == target:
            return
        if not use_postgres():
            DB_PATH.parent.mkdir(parents=True, exist_ok=True)
        init_db()
        _READY_FOR = target


def db_backend() -> str:
    return "postgres" if use_postgres() else "sqlite"


class Row(tuple):
    """Result row for PostgreSQL that behaves like sqlite3.Row: row[0], row["col"], keys(), dict(row)."""

    _cols: tuple[str, ...]

    def __new__(cls, values: Any, cols: tuple[str, ...]):
        obj = super().__new__(cls, values)
        obj._cols = cols
        return obj

    def __getitem__(self, key):  # type: ignore[override]
        if isinstance(key, str):
            try:
                return super().__getitem__(self._cols.index(key))
            except ValueError:
                raise IndexError(f"No such column: {key}") from None
        return super().__getitem__(key)

    def keys(self) -> list[str]:
        return list(self._cols)


def _pg_row_factory(cursor):
    cols = tuple(c.name for c in (cursor.description or ()))

    def make(values):
        return Row(values, cols)

    return make


_INSERT_OR_IGNORE = re.compile(r"^\s*INSERT\s+OR\s+IGNORE\s+INTO\b", re.IGNORECASE)
_INSERT_OR_REPLACE = re.compile(r"^\s*INSERT\s+OR\s+REPLACE\b", re.IGNORECASE)


def _to_pg_sql(sql: str, has_params: bool) -> str:
    """Translate the portable (SQLite-flavoured) SQL used by the app into PostgreSQL."""
    if _INSERT_OR_REPLACE.match(sql):
        raise ValueError("INSERT OR REPLACE is not portable; use INSERT ... ON CONFLICT ... DO UPDATE")
    ignore = bool(_INSERT_OR_IGNORE.match(sql))
    if ignore:
        sql = _INSERT_OR_IGNORE.sub("INSERT INTO", sql, count=1).rstrip().rstrip(";") + " ON CONFLICT DO NOTHING"
    if not has_params:
        return sql
    out: list[str] = []
    in_str = False
    for ch in sql:
        if ch == "'":
            in_str = not in_str
        if ch == "%":
            out.append("%%")
        elif ch == "?" and not in_str:
            out.append("%s")
        else:
            out.append(ch)
    return "".join(out)


def _pg_ddl(script: str) -> str:
    # SQLite REAL is 8-byte; PostgreSQL REAL is 4-byte, so map to DOUBLE PRECISION to keep precision.
    return re.sub(r"\bREAL\b", "DOUBLE PRECISION", script)


class _PgConnection:
    """Thin adapter giving a psycopg connection the sqlite3-style API the app uses."""

    def __init__(self, raw) -> None:
        self._raw = raw

    def execute(self, sql: str, params: Any = ()):
        has_params = bool(params)
        return self._raw.execute(_to_pg_sql(sql, has_params), params if has_params else None)

    def executescript(self, script: str) -> None:
        self._raw.execute(_pg_ddl(script))

    def commit(self) -> None:
        self._raw.commit()

    def rollback(self) -> None:
        self._raw.rollback()

    def close(self) -> None:
        self._raw.close()


def _connect_pg() -> _PgConnection:
    import psycopg  # imported lazily so SQLite-only setups do not need the driver

    raw = psycopg.connect(
        database_url(),
        row_factory=_pg_row_factory,
        connect_timeout=10,
        # Required for Neon/Supabase pooled (pgbouncer transaction-mode) endpoints.
        prepare_threshold=None,
    )
    return _PgConnection(raw)


def serialize_writes(conn: Any, key: str) -> None:
    """Serialize a read-then-write critical section across processes (e.g. registration).

    SQLite is already serialized by _DB_LOCK; PostgreSQL needs a transaction-scoped advisory lock.
    """
    if use_postgres():
        digest = int.from_bytes(hashlib.sha256(key.encode("utf-8")).digest()[:8], "big", signed=True)
        conn.execute("SELECT pg_advisory_xact_lock(?)", (digest,))


@contextmanager
def get_conn() -> Iterator[Any]:
    if use_postgres():
        conn = _connect_pg()
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()
        return
    with _DB_LOCK:
        conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("PRAGMA journal_mode = WAL")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()


def _create_schema(conn: Any) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            user_id TEXT PRIMARY KEY,
            role TEXT NOT NULL CHECK(role IN ('student', 'employer')),
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            full_name TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS auth_sessions (
            token_hash TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            role TEXT NOT NULL,
            created_at TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS password_resets (
            reset_id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            code_hash TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            used INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS student_profiles (
            user_id TEXT PRIMARY KEY,
            learner_id TEXT NOT NULL UNIQUE,
            college_name TEXT NOT NULL DEFAULT '',
            college_tier TEXT NOT NULL DEFAULT 'Not specified',
            degree_branch TEXT NOT NULL DEFAULT '',
            year_of_study TEXT NOT NULL DEFAULT '',
            marks_percent REAL,
            preferred_language TEXT NOT NULL DEFAULT 'English',
            device TEXT NOT NULL DEFAULT 'mid smartphone',
            connectivity TEXT NOT NULL DEFAULT 'stable',
            weekly_hours_available INTEGER NOT NULL DEFAULT 8,
            target_role TEXT NOT NULL DEFAULT 'J01',
            bio TEXT NOT NULL DEFAULT '',
            github_url TEXT NOT NULL DEFAULT '',
            portfolio_url TEXT NOT NULL DEFAULT '',
            projects_json TEXT NOT NULL DEFAULT '[]',
            certifications_json TEXT NOT NULL DEFAULT '[]',
            achievements_json TEXT NOT NULL DEFAULT '[]',
            self_reported_skills_json TEXT NOT NULL DEFAULT '[]',
            artefacts_json TEXT NOT NULL DEFAULT '[]',
            is_mock_seed INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS employer_profiles (
            user_id TEXT PRIMARY KEY,
            company_name TEXT NOT NULL,
            designation TEXT NOT NULL DEFAULT '',
            company_website TEXT NOT NULL DEFAULT '',
            location TEXT NOT NULL DEFAULT '',
            FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS verified_skills (
            learner_id TEXT NOT NULL,
            skill_id TEXT NOT NULL,
            level INTEGER NOT NULL,
            level_label TEXT NOT NULL,
            theta REAL NOT NULL DEFAULT 0.0,
            evidence_source TEXT NOT NULL,
            evidence_note TEXT NOT NULL DEFAULT '',
            updated_at TEXT NOT NULL,
            PRIMARY KEY (learner_id, skill_id)
        );

        CREATE TABLE IF NOT EXISTS assessment_records (
            record_id TEXT PRIMARY KEY,
            learner_id TEXT NOT NULL,
            user_id TEXT,
            session_id TEXT,
            kind TEXT NOT NULL CHECK(kind IN ('adaptive_quiz', 'open_answer')),
            language TEXT NOT NULL DEFAULT 'en',
            prompt_id TEXT,
            theta REAL,
            level INTEGER NOT NULL,
            level_label TEXT NOT NULL,
            correct_count INTEGER,
            total_questions INTEGER,
            anti_cheat_status TEXT NOT NULL DEFAULT 'VERIFIED',
            anti_cheat_signals_json TEXT NOT NULL DEFAULT '[]',
            reasons_json TEXT NOT NULL DEFAULT '[]',
            skill_updates_json TEXT NOT NULL DEFAULT '[]',
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE SET NULL
        );

        CREATE INDEX IF NOT EXISTS idx_assess_learner ON assessment_records(learner_id);

        CREATE TABLE IF NOT EXISTS completed_milestones (
            user_id TEXT NOT NULL,
            milestone_key TEXT NOT NULL,
            completed_at TEXT NOT NULL,
            PRIMARY KEY (user_id, milestone_key),
            FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS opportunities (
            opportunity_id TEXT PRIMARY KEY,
            employer_user_id TEXT NOT NULL,
            company_name TEXT NOT NULL,
            title TEXT NOT NULL,
            description TEXT NOT NULL,
            required_skills_json TEXT NOT NULL DEFAULT '[]',
            preferred_projects TEXT NOT NULL DEFAULT '',
            eligibility TEXT NOT NULL DEFAULT 'Open to all branches & college tiers',
            openings INTEGER NOT NULL DEFAULT 1,
            deadline TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'closed')),
            created_at TEXT NOT NULL,
            FOREIGN KEY (employer_user_id) REFERENCES users(user_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS applications (
            application_id TEXT PRIMARY KEY,
            opportunity_id TEXT NOT NULL,
            student_user_id TEXT NOT NULL,
            learner_id TEXT NOT NULL,
            cover_note TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'Applied',
            applied_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE (opportunity_id, student_user_id),
            FOREIGN KEY (opportunity_id) REFERENCES opportunities(opportunity_id) ON DELETE CASCADE,
            FOREIGN KEY (student_user_id) REFERENCES users(user_id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS shortlists (
            shortlist_id TEXT PRIMARY KEY,
            employer_user_id TEXT NOT NULL,
            opportunity_id TEXT,
            opportunity_key TEXT NOT NULL DEFAULT '__general__',
            student_user_id TEXT,
            learner_id TEXT NOT NULL,
            stage TEXT NOT NULL DEFAULT 'Shortlisted',
            notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE (employer_user_id, learner_id, opportunity_key),
            FOREIGN KEY (employer_user_id) REFERENCES users(user_id) ON DELETE CASCADE,
            FOREIGN KEY (opportunity_id) REFERENCES opportunities(opportunity_id) ON DELETE SET NULL,
            FOREIGN KEY (student_user_id) REFERENCES users(user_id) ON DELETE SET NULL
        );

        CREATE TABLE IF NOT EXISTS employer_feedback (
            feedback_id TEXT PRIMARY KEY,
            employer_user_id TEXT NOT NULL,
            application_id TEXT,
            learner_id TEXT NOT NULL,
            company_name TEXT NOT NULL DEFAULT '',
            status_context TEXT NOT NULL DEFAULT '',
            rating INTEGER,
            message TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (employer_user_id) REFERENCES users(user_id) ON DELETE CASCADE,
            FOREIGN KEY (application_id) REFERENCES applications(application_id) ON DELETE SET NULL
        );

        -- Adaptive-assessment sessions (replaces the old in-process engine._SESSIONS dict so a quiz can
        -- continue on any serverless instance). state_json holds the full engine session document.
        CREATE TABLE IF NOT EXISTS assessment_sessions (
            session_id TEXT PRIMARY KEY,
            learner_id TEXT NOT NULL,
            state_json TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_asess_learner ON assessment_sessions(learner_id, created_at);
        """
    )


def init_db() -> None:
    """Create schema and idempotently seed mock learners, demo employers, and opportunities."""
    from engine import compute_baseline_profile, load_datasets

    ds = load_datasets()
    now = utc_now()

    with get_conn() as conn:
        if use_postgres():
            # Several cold-starting instances may initialise at once; let exactly one do the work.
            serialize_writes(conn, "skillproof-init-db")
        _create_schema(conn)

        existing_students = conn.execute("SELECT COUNT(*) FROM student_profiles WHERE is_mock_seed = 1").fetchone()[0]
        if existing_students == 0:
            # One shared scrypt hash for seeded mock learners (fast startup + real scrypt verification!).
            student_demo_hash = hash_password_raw("Student@123")
            employer_demo_hash = hash_password_raw("Employer@123")

            for l in ds["learners_list"]:
                lid = l["learner_id"]
                uid = f"STU-{lid}"
                email = f"{lid.lower()}@skillproof.demo"
                conn.execute(
                    """
                    INSERT OR IGNORE INTO users (user_id, role, email, password_hash, full_name, created_at, updated_at)
                    VALUES (?, 'student', ?, ?, ?, ?, ?)
                    """,
                    (uid, email, student_demo_hash, l["first_name"], now, now),
                )

                self_skills = [
                    {"skill_id": sid, "self_level": 2, "evidence_text": "Self-reported on profile"}
                    for sid in l.get("claimed_skills", [])
                ]
                artefacts = l.get("artefacts", [])
                projects = [
                    {"title": a, "description": "Listed project artefact from learner intake.", "url": ""}
                    for a in artefacts
                    if "no projects" not in a.lower()
                ]
                college_label = f"Mock {l['college_tier']} College"
                conn.execute(
                    """
                    INSERT OR IGNORE INTO student_profiles (
                        user_id, learner_id, college_name, college_tier, degree_branch, year_of_study,
                        marks_percent, preferred_language, device, connectivity, weekly_hours_available,
                        target_role, bio, github_url, portfolio_url,
                        projects_json, certifications_json, achievements_json,
                        self_reported_skills_json, artefacts_json, is_mock_seed
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
                    """,
                    (
                        uid,
                        lid,
                        college_label,
                        l["college_tier"],
                        "B.E. / B.Sc. (Computer & IT)",
                        "Final Year",
                        float(l["marks_percent"]),
                        l["preferred_language"],
                        l["device"],
                        l["connectivity"],
                        int(l["weekly_hours_available"]),
                        l["target_role"],
                        f"Learner exploring {ds['roles_map'][l['target_role']]['title']} roles via SkillProof.",
                        "",
                        "",
                        json.dumps(projects, ensure_ascii=False),
                        "[]",
                        "[]",
                        json.dumps(self_skills, ensure_ascii=False),
                        json.dumps(artefacts, ensure_ascii=False),
                    ),
                )

                # Seed baseline verified skills strictly from past_attempts.csv + artefact preliminary evidence.
                base = compute_baseline_profile(lid)
                for sk_id, info in base["skills"].items():
                    conn.execute(
                        """
                        INSERT OR IGNORE INTO verified_skills
                        (learner_id, skill_id, level, level_label, theta, evidence_source, evidence_note, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            lid,
                            sk_id,
                            int(info["level"]),
                            str(info["level_label"]),
                            float(info["theta"]),
                            str(info["evidence_source"]),
                            str(info.get("evidence_note", "")),
                            now,
                        ),
                    )

            # Seed 2 demo employers
            employers = [
                ("EMP-001", "recruiter@cyberspade.demo", "Ananya Rao", "CyberSpade Tech", "Campus Talent Lead", "https://cyberspade.demo", "Hubballi / Remote"),
                ("EMP-002", "talent@kaveridata.demo", "Prakash Shetty", "Kaveri Data Labs", "Hiring Manager", "https://kaveridata.demo", "Bengaluru / Hybrid"),
            ]
            for uid, email, name, company, desig, site, loc in employers:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO users (user_id, role, email, password_hash, full_name, created_at, updated_at)
                    VALUES (?, 'employer', ?, ?, ?, ?, ?)
                    """,
                    (uid, email, employer_demo_hash, name, now, now),
                )
                conn.execute(
                    """
                    INSERT OR IGNORE INTO employer_profiles (user_id, company_name, designation, company_website, location)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (uid, company, desig, site, loc),
                )

            # Seed 4 active opportunities grounded in jobs/roles.json
            opps = [
                (
                    "OPP-J01", "EMP-001", "CyberSpade Tech",
                    "Junior Software Developer",
                    "Build clean Python APIs, query SQL databases, use Git, and fix bugs. Zero college-tier filter - skill evidence first.",
                    [{"skill_id": "S01", "min_level": 2}, {"skill_id": "S05", "min_level": 2}, {"skill_id": "S04", "min_level": 2}, {"skill_id": "S07", "min_level": 2}],
                    "At least 1 Python script, database mini-project, or bug-report portfolio.",
                    "Open to all colleges, branches, and freshers.",
                    4, "2027-01-31",
                ),
                (
                    "OPP-J02", "EMP-001", "CyberSpade Tech",
                    "Web Developer Trainee",
                    "Build and maintain responsive company websites using HTML, CSS, JavaScript, and basic APIs.",
                    [{"skill_id": "S03", "min_level": 2}, {"skill_id": "S02", "min_level": 2}, {"skill_id": "S04", "min_level": 1}],
                    "Small live or local website project / quiz game.",
                    "Freshers welcome; portfolio valued over marks.",
                    3, "2027-02-15",
                ),
                (
                    "OPP-J03", "EMP-002", "Kaveri Data Labs",
                    "Junior Data Analyst",
                    "Prepare weekly sales reports using Excel, SQL, and basic statistics; explain insights clearly in English, Hindi, or Kannada.",
                    [{"skill_id": "S10", "min_level": 2}, {"skill_id": "S05", "min_level": 2}, {"skill_id": "S11", "min_level": 2}],
                    "Expense tracker, rainfall chart, or spreadsheet analysis.",
                    "No marks cutoff; regional language fluency is a plus.",
                    2, "2027-02-10",
                ),
                (
                    "OPP-J04", "EMP-002", "Kaveri Data Labs",
                    "QA Tester Intern",
                    "Design test cases, find edge-case bugs, and write clear bug reports with attention to detail.",
                    [{"skill_id": "S09", "min_level": 2}, {"skill_id": "S30", "min_level": 2}, {"skill_id": "S16", "min_level": 2}],
                    "Written bug reports or test checklist for any app.",
                    "All backgrounds welcome.",
                    3, "2027-02-20",
                ),
            ]
            for oid, euid, comp, title, desc, req_sk, proj, elig, openings, deadline in opps:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO opportunities (
                        opportunity_id, employer_user_id, company_name, title, description,
                        required_skills_json, preferred_projects, eligibility, openings, deadline, status, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
                    """,
                    (oid, euid, comp, title, desc, json.dumps(req_sk), proj, elig, openings, deadline, now),
                )

            # Seed initial realistic applications + shortlists so dashboards open with live data
            seed_apps = [
                ("APP-SEED1", "OPP-J01", "STU-L089", "L089", "Solved Python & SQL tasks with 93% accuracy on adaptive baseline.", "Shortlisted"),
                ("APP-SEED2", "OPP-J03", "STU-L019", "L019", "Strong Hindi communication & analytical baseline.", "Under review"),
                ("APP-SEED3", "OPP-J01", "STU-L093", "L093", "Interested in backend/support roles; Kannada preferred.", "Applied"),
            ]
            for aid, oid, suid, lid, note, status in seed_apps:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO applications (
                        application_id, opportunity_id, student_user_id, learner_id,
                        cover_note, status, applied_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (aid, oid, suid, lid, note, status, now, now),
                )

            conn.execute(
                """
                INSERT OR IGNORE INTO shortlists (
                    shortlist_id, employer_user_id, opportunity_id, opportunity_key,
                    student_user_id, learner_id, stage, notes, created_at, updated_at
                ) VALUES (?, 'EMP-001', 'OPP-J01', 'OPP-J01', 'STU-L089', 'L089', 'Shortlisted', 'High verified accuracy despite low-data connectivity.', ?, ?)
                """,
                ("SHL-SEED1", now, now),
            )
            conn.execute(
                """
                INSERT OR IGNORE INTO employer_feedback (
                    feedback_id, employer_user_id, application_id, learner_id,
                    company_name, status_context, rating, message, created_at
                ) VALUES (?, 'EMP-001', 'APP-SEED1', 'L089', 'CyberSpade Tech', 'Shortlisted', 5, 'Strong verified Python and SQL fundamentals. Please review Git basics before the technical chat.', ?)
                """,
                ("FDB-SEED1", now),
            )


def get_next_student_learner_id(conn: Any) -> str:
    row = conn.execute(
        "SELECT COUNT(*) FROM student_profiles WHERE learner_id LIKE 'U%'"
    ).fetchone()
    idx = int(row[0]) + 1
    while True:
        candidate = f"U{idx:03d}"
        exists = conn.execute("SELECT 1 FROM student_profiles WHERE learner_id = ?", (candidate,)).fetchone()
        if not exists:
            return candidate
        idx += 1


def load_student_for_engine(learner_id: str) -> dict[str, Any] | None:
    """Return a learner-compatible dict for registered Uxxx students (or any DB student)."""
    with get_conn() as conn:
        row = conn.execute(
            """
            SELECT u.user_id, u.full_name, u.email, sp.*
            FROM student_profiles sp
            JOIN users u ON u.user_id = sp.user_id
            WHERE sp.learner_id = ?
            """,
            (learner_id,),
        ).fetchone()
        if not row:
            return None
        self_skills = json.loads(row["self_reported_skills_json"] or "[]")
        artefacts = json.loads(row["artefacts_json"] or "[]")
        projects = json.loads(row["projects_json"] or "[]")
        if not artefacts and projects:
            artefacts = [p.get("title", "") for p in projects if p.get("title")]
        return {
            "learner_id": row["learner_id"],
            "first_name": row["full_name"],
            "gender": "Not disclosed",
            "college_tier": row["college_tier"],
            "marks_percent": row["marks_percent"],
            "preferred_language": row["preferred_language"],
            "device": row["device"],
            "connectivity": row["connectivity"],
            "weekly_hours_available": int(row["weekly_hours_available"]),
            "target_role": row["target_role"],
            "claimed_skills": [s["skill_id"] for s in self_skills if isinstance(s, dict) and s.get("skill_id")],
            "artefacts": artefacts,
            "is_registered": row["is_mock_seed"] == 0,
        }


def get_db_verified_skills(learner_id: str) -> dict[str, dict[str, Any]]:
    from engine import load_datasets

    tax_map = load_datasets()["taxonomy_map"]
    out: dict[str, dict[str, Any]] = {}
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM verified_skills WHERE learner_id = ?", (learner_id,)).fetchall()
    for r in rows:
        sid = r["skill_id"]
        if sid not in tax_map:
            continue
        out[sid] = {
            "skill_id": sid,
            "skill": tax_map[sid]["skill"],
            "level": int(r["level"]),
            "level_label": r["level_label"],
            "theta": float(r["theta"]),
            "attempts": 1,
            "accuracy": None,
            "evidence_source": r["evidence_source"],
            "evidence_note": r["evidence_note"],
        }
    return out


def upsert_verified_skills_and_record(
    learner_id: str,
    kind: str,
    language: str,
    level: int,
    level_label: str,
    theta: float | None,
    anti_cheat_status: str,
    anti_cheat_signals: list[dict[str, Any]],
    skill_updates: dict[str, dict[str, Any]],
    session_id: str | None = None,
    prompt_id: str | None = None,
    correct_count: int | None = None,
    total_questions: int | None = None,
    reasons: list[str] | None = None,
) -> str | None:
    """Authorized write path for assessment results & verified skills (never called by employers)."""
    now = utc_now()
    rec_id = f"ASR-{secrets.token_hex(4).upper()}"
    with get_conn() as conn:
        prof = conn.execute("SELECT user_id FROM student_profiles WHERE learner_id = ?", (learner_id,)).fetchone()
        user_id = prof["user_id"] if prof else None
        if not prof:
            return None

        updates_list = []
        for sk_id, info in skill_updates.items():
            lvl = int(info["level"])
            lbl = str(info["level_label"])
            th = float(info.get("theta", 0.0))
            src = str(info.get("evidence_source", kind))
            note = f"Verified via {kind} ({session_id or rec_id})"
            conn.execute(
                """
                INSERT INTO verified_skills (learner_id, skill_id, level, level_label, theta, evidence_source, evidence_note, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(learner_id, skill_id) DO UPDATE SET
                    level = CASE WHEN excluded.level >= verified_skills.level THEN excluded.level ELSE verified_skills.level END,
                    level_label = CASE WHEN excluded.level >= verified_skills.level THEN excluded.level_label ELSE verified_skills.level_label END,
                    theta = CASE WHEN excluded.level >= verified_skills.level THEN excluded.theta ELSE verified_skills.theta END,
                    evidence_source = CASE WHEN excluded.level >= verified_skills.level THEN excluded.evidence_source ELSE verified_skills.evidence_source END,
                    evidence_note = CASE WHEN excluded.level >= verified_skills.level THEN excluded.evidence_note ELSE verified_skills.evidence_note END,
                    updated_at = excluded.updated_at
                """,
                (learner_id, sk_id, lvl, lbl, th, src, note, now),
            )
            updates_list.append({"skill_id": sk_id, "skill": info.get("skill", sk_id), "level": lvl, "level_label": lbl, "evidence_source": src})

        conn.execute(
            """
            INSERT INTO assessment_records (
                record_id, learner_id, user_id, session_id, kind, language, prompt_id, theta,
                level, level_label, correct_count, total_questions,
                anti_cheat_status, anti_cheat_signals_json, reasons_json, skill_updates_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                rec_id,
                learner_id,
                user_id,
                session_id,
                kind,
                language,
                prompt_id,
                theta,
                int(level),
                level_label,
                correct_count,
                total_questions,
                anti_cheat_status,
                json.dumps(anti_cheat_signals, ensure_ascii=False),
                json.dumps(reasons or [], ensure_ascii=False),
                json.dumps(updates_list, ensure_ascii=False),
                now,
            ),
        )
    return rec_id


# ---------------------------------------------------------------------------
# Persistent adaptive-assessment sessions (replaces engine._SESSIONS)
# ---------------------------------------------------------------------------

SESSION_RETENTION_DAYS = 30


def _json_default(o: Any) -> Any:
    """Make numpy scalars/arrays JSON-serialisable."""
    if hasattr(o, "item") and callable(o.item):
        try:
            return o.item()
        except Exception:
            pass
    if hasattr(o, "tolist"):
        return o.tolist()
    raise TypeError(f"Object of type {type(o).__name__} is not JSON serializable")


def _session_ts() -> str:
    # Microsecond precision so "latest session" ordering is stable within a second.
    return datetime.now(timezone.utc).isoformat()


def save_assessment_session(session: dict[str, Any], *, create: bool = False) -> None:
    now = _session_ts()
    state = json.dumps(session, ensure_ascii=False, default=_json_default)
    with get_conn() as conn:
        if create:
            conn.execute(
                "INSERT INTO assessment_sessions (session_id, learner_id, state_json, created_at, updated_at) "
                "VALUES (?, ?, ?, ?, ?)",
                (session["session_id"], session["learner_id"], state, now, now),
            )
            cutoff = (datetime.now(timezone.utc) - timedelta(days=SESSION_RETENTION_DAYS)).isoformat()
            conn.execute("DELETE FROM assessment_sessions WHERE created_at < ?", (cutoff,))
        else:
            conn.execute(
                "UPDATE assessment_sessions SET state_json = ?, updated_at = ? WHERE session_id = ?",
                (state, now, session["session_id"]),
            )


def load_assessment_session(session_id: str) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT state_json FROM assessment_sessions WHERE session_id = ?", (session_id,)
        ).fetchone()
    return json.loads(row["state_json"]) if row else None


def latest_sessions_by_learner() -> dict[str, dict[str, Any]]:
    """Most recently created session per learner (used by recruiter discovery)."""
    out: dict[str, dict[str, Any]] = {}
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT learner_id, state_json FROM assessment_sessions ORDER BY created_at DESC"
        ).fetchall()
    for r in rows:
        if r["learner_id"] not in out:
            out[r["learner_id"]] = json.loads(r["state_json"])
    return out
