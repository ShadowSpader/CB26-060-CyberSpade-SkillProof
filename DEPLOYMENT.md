# Deploying SkillProof on Vercel

SkillProof is a FastAPI app (`main.py` exposes `app`). Vercel's native FastAPI support detects it
automatically: **no `vercel.json` and no legacy `routes`/`builds` are needed.** Python is pinned to 3.12
by `.python-version`; dependencies come from `requirements.txt`; `.vercelignore` trims the bundle.

## Why the first deployment returned `500 FUNCTION_INVOCATION_FAILED`

`main.py` called `init_db()` from the FastAPI lifespan (startup). `db.py` opened `skillproof.db`
next to the source files, but a Vercel function's filesystem is **read-only except `/tmp`**, so
`sqlite3.connect()` raised `OperationalError: unable to open database file`, the ASGI app failed to start,
and every request (including `/api/health` and `/`) returned the platform 500.
(Reproduced locally on a read-only copy of the project; see "Test results" in the change report.)

Two further problems would have bitten right after that was fixed:

* adaptive-assessment sessions lived in an in-process dict (`engine._SESSIONS`), which separate/ recycled
  serverless instances do not share; and
* credential signing silently fell back to a public demo key when `SKILLPROOF_SECRET` was unset.

## Two modes

| Mode | When | Persistence |
|---|---|---|
| **Temporary** (SQLite in `/tmp`) | on Vercel with **no** `DATABASE_URL` | **None guaranteed.** `/tmp` is per-instance and discarded on cold start/redeploy, so accounts, assessments and applications can vanish and a quiz can break if its next request lands on another instance. Demo only. |
| **Permanent** (PostgreSQL) | `DATABASE_URL` set | Users, assessments, applications **and adaptive sessions** are stored in Postgres. |

## Permanent setup (Neon or Supabase)

1. Create a Postgres database. Neon: copy the **pooled** connection string (host contains `-pooler`).
   Supabase: Project Settings -> Database -> Connection string -> *Transaction pooler* (port 6543).
   Keep `sslmode=require`.
2. Create the schema and seed the mock kit (one time, from your machine; safe to repeat):
   ```bash
   pip install -r requirements.txt
   export DATABASE_URL='postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require'
   python migrate_db.py
   # optional: carry over accounts/assessments from a local SQLite file
   python migrate_db.py --from-sqlite skillproof.db
   ```
   (If you skip this, the app creates and seeds the schema itself on the first `/api/*` request, under a
   Postgres advisory lock so concurrent cold starts are safe.)
3. Add environment variables in Vercel (Production **and** Preview):
   ```bash
   vercel env add DATABASE_URL production
   vercel env add SKILLPROOF_SECRET production        # >= 32 chars:  python -c "import secrets; print(secrets.token_urlsafe(48))"
   vercel env add GEMINI_API_KEY production           # optional
   vercel env add SKILLPROOF_DEMO_MODE production     # optional: "1" shows the password-reset code on screen
   vercel env add SKILLPROOF_CORS_ORIGINS production  # optional: origins allowed to call /api cross-origin
   ```
4. Deploy and verify:
   ```bash
   vercel deploy --prod
   curl https://<your-deployment>/api/health        # expect "database_backend": "postgres", "signing_secret_ok": true
   ```
   Deployments under a team often have **Vercel Authentication** enabled, which answers every request
   with a 302 to vercel.com SSO. Test with `vercel curl /api/health --deployment <url>` or disable
   protection for the environment you want to expose publicly.

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes (permanent) | PostgreSQL URL. Unset -> SQLite. |
| `SKILLPROOF_SECRET` | **yes in production** (>= 32 chars) | HMAC key for credentials. Missing/short -> credential endpoints return 503 (no insecure fallback). |
| `GEMINI_API_KEY` | no | Live Gemini answers; offline helper otherwise. |
| `SKILLPROOF_ENV` | no | `production`/`development`; defaults to production on Vercel. |
| `SKILLPROOF_DEMO_MODE` | no | `1` returns the password-reset code in the API response. Default off in production. |
| `SKILLPROOF_CORS_ORIGINS` | no | Comma-separated origins. Default `*` locally, none in production. |
| `SKILLPROOF_DB_PATH` | no | Custom SQLite path (dev/tests). |

Never commit `.env`; `.gitignore` excludes it and CI fails if it is tracked.

## Local development (unchanged)

```bash
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn main:app --reload                  # SQLite at ./skillproof.db, demo secret, CORS *
python -m unittest discover -s tests -v    # isolated temp SQLite database
# run the suite against a THROWAWAY Postgres:
DATABASE_URL=postgresql://... SKILLPROOF_ALLOW_PG_TESTS=1 python -m unittest discover -s tests -v
```

## SQLite -> PostgreSQL review (what changed)

All SQL stays in one portable dialect with `?` placeholders; `db.py` translates at the boundary for Postgres.

| SQLite-ism | Handling |
|---|---|
| `?` placeholders, literal `%` in `LIKE` | translated to `%s` / `%%` (string literals respected) |
| `INSERT OR IGNORE` (seed data) | translated to `INSERT ... ON CONFLICT DO NOTHING` |
| `INSERT OR REPLACE` (milestones) | rewritten in source as `ON CONFLICT ... DO UPDATE` (valid in both) |
| `REAL` columns | `DOUBLE PRECISION` on Postgres (SQLite REAL is 8 bytes, PG REAL is 4) |
| `PRAGMA foreign_keys / journal_mode=WAL`, `executescript` | SQLite only; Postgres enforces FKs natively and runs the DDL script directly |
| `sqlite3.Row` access by index/name, `dict(row)` | `db.Row` provides the same behaviour for psycopg |
| process-wide `threading.RLock` | SQLite only; Postgres uses a per-connection transaction + advisory locks for registration and init |
| `ON CONFLICT(...) DO UPDATE ... excluded.*` | already valid Postgres |
| in-memory `_SESSIONS` | `assessment_sessions` table (JSON state), purged after 30 days |

## Known limitations

* Temporary `/tmp` mode is not durable (see above).
* Adaptive sessions are looked up by an 8-hex-char id with no ownership check beyond the existing RBAC
  (unchanged from the original API contract).
* Seeded demo accounts (`*@skillproof.demo`) keep their documented public demo passwords; delete or rotate
  them in the database for a non-demo deployment.
* Each DB call opens a connection (use the pooled URL); there is no application-level connection pool.
* No email provider: password reset only works with `SKILLPROOF_DEMO_MODE=1`.
