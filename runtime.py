"""Runtime/environment detection shared by db.py, credentials.py, auth.py and main.py.

Kept dependency-free so every module can import it without cycles.

Environment variables (see .env.example):
    DATABASE_URL         PostgreSQL URL (Neon/Supabase). When set, PostgreSQL is used instead of SQLite.
    SKILLPROOF_DB_PATH   Override the SQLite file location (local/dev/tests only).
    SKILLPROOF_SECRET    HMAC signing secret for blind credentials. REQUIRED in production.
    SKILLPROOF_ENV       "production" | "development". Defaults to "production" on Vercel, else "development".
    SKILLPROOF_DEMO_MODE "1" exposes the on-screen password-reset code (demo only). Default: on locally, off in production.
    SKILLPROOF_CORS_ORIGINS  Comma-separated allowed origins. Default: "*" locally, same-origin only in production.
"""

from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent


def _load_dotenv() -> None:
    """Minimal stdlib .env loader for LOCAL development (never overrides real environment variables).

    On Vercel there is no .env file; values come from the project's Environment Variables.
    """
    path = BASE_DIR / ".env"
    if os.environ.get("VERCEL") or not path.is_file():
        return
    try:
        for raw in path.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key, val = key.strip(), val.strip().strip('"').strip("'")
            if key and val and key not in os.environ:
                os.environ[key] = val
    except OSError:
        pass


_load_dotenv()

# Vercel sets VERCEL=1 in both build and runtime.
ON_VERCEL = bool(os.environ.get("VERCEL"))

# Vercel (and AWS Lambda underneath it) only allows writes to /tmp.
VERCEL_TMP_DIR = Path("/tmp")

MIN_SECRET_LENGTH = 32


def database_url() -> str | None:
    """PostgreSQL connection string, or None when running on SQLite."""
    url = (os.environ.get("DATABASE_URL") or "").strip()
    if not url:
        return None
    # Some providers (Heroku-style) still emit the legacy scheme; psycopg wants "postgresql://".
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    return url


def use_postgres() -> bool:
    return database_url() is not None


def is_production() -> bool:
    env = (os.environ.get("SKILLPROOF_ENV") or "").strip().lower()
    if env:
        return env in ("production", "prod")
    return ON_VERCEL


def demo_mode() -> bool:
    """Whether demo-only conveniences (on-screen OTP) are enabled."""
    raw = os.environ.get("SKILLPROOF_DEMO_MODE")
    if raw is not None and raw.strip() != "":
        return raw.strip().lower() in ("1", "true", "yes", "on")
    return not is_production()


def sqlite_path() -> Path:
    """Where the SQLite file lives.

    * explicit SKILLPROOF_DB_PATH wins;
    * on Vercel the project directory is read-only, so use /tmp (EPHEMERAL, per-instance);
    * otherwise the original location next to the source files.
    """
    override = (os.environ.get("SKILLPROOF_DB_PATH") or "").strip()
    if override:
        return Path(override).expanduser()
    if ON_VERCEL:
        return VERCEL_TMP_DIR / "skillproof.db"
    return BASE_DIR / "skillproof.db"


def cors_origins() -> list[str]:
    raw = os.environ.get("SKILLPROOF_CORS_ORIGINS")
    if raw is not None and raw.strip():
        return [o.strip() for o in raw.split(",") if o.strip()]
    return [] if is_production() else ["*"]
