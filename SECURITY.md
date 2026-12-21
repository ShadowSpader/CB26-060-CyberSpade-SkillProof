# Security Policy

## Supported Scope

SkillProof is built for **CodeBharat 2026 Phase 2 (Problem Statement 3)** using fictional mock data only. Do not store real personal student records or production credentials without completing a full deployment hardening review.

## Built-In Security Controls

- **Password hashing:** Salted `hashlib.scrypt` (`N=16384, r=8, p=1`, random 16-byte salt, `dklen=32`), verified in constant time with `hmac.compare_digest`.
- **Session tokens:** 32-byte `secrets.token_urlsafe(32)` tokens stored only as SHA-256 hashes in SQLite (`auth_sessions`, 7-day expiry).
- **Password reset OTPs:** Single-use 6-digit codes stored as SHA-256 hashes with 20-minute expiration; resetting revokes all active sessions for that user.
- **Role-Based Access Control:** `require_student` and `require_employer` guards isolate student and employer API routes. Verified skill records are writable only via assessment routes.
- **Blind HMAC-SHA256 credentials:** Canonical sorted JSON signed with `SKILLPROOF_SECRET` and verified with `hmac.compare_digest`. Rejects any payload containing forbidden demographic fields.
- **Secrets management:** `.env` and `*.db*` are ignored in `.gitignore`. Optional `GEMINI_API_KEY` is loaded from environment or `.env` and never exposed via `/api/ai/status`.
- **LLM privacy boundary:** `ai_assistant.py` never transmits `name`, `email`, `college_name`, `college_tier`, `marks_percent`, `gender`, or `home_language` to Google Gemini.

## Known Offline / Hackathon Disclosures

1. **Forgot Password OTP display:** Because no SMTP server is bundled for offline judging, `/api/auth/forgot-password` returns a hashed 6-digit demo reset code directly in the UI. Replace with email/SMS delivery before production use.
2. **Credential signing fallback key:** If `SKILLPROOF_SECRET` is unset, `credentials.py` falls back to a local demo key so exported credentials stay verifiable across reloads. Always set a strong random `SKILLPROOF_SECRET` in production.
3. **CORS configuration:** `allow_origins=["*"]` (`allow_credentials=False`) is enabled in `main.py` so mobile clients on local Wi-Fi can reach `/api/*`. Restrict `allow_origins` to your HTTPS origin in production.
4. **Gemini free-tier data notice:** When using Google AI Studio's free tier, inputs may be reviewed by Google to improve models. Avoid entering sensitive personal data or passwords into **Ask AI**.
5. **Demo credentials:** Default demo account passwords are excluded from documentation (`README.md`).

## Reporting a Vulnerability

Please report security issues privately through GitHub Security Advisories on this repository (do not open a public issue containing exploit details or secrets). Include reproduction steps, affected endpoint/file, and expected vs. actual behavior.

## Production hardening (Vercel / PostgreSQL release)

* **Signing secret:** with `SKILLPROOF_ENV=production` (automatic on Vercel) `SKILLPROOF_SECRET` (>= 32 chars) is
  mandatory; the public demo key is only used outside production. Credential endpoints return 503 until it is set.
* **CORS:** `allow_origins` is no longer hard-coded to `*` in production; set `SKILLPROOF_CORS_ORIGINS` to allow
  specific origins. Local development still defaults to `*`.
* **Password-reset code:** the on-screen code is returned only when `SKILLPROOF_DEMO_MODE=1` (default off in production).
* **Persistence:** adaptive sessions and accounts live in PostgreSQL (`DATABASE_URL`); see `DEPLOYMENT.md`.
