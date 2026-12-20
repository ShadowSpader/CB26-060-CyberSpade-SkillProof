# SkillProof Mobile App (Standalone On-Device Android APK)

Standalone **zero-laptop, zero-internet** Capacitor Android app for **SkillProof** (CodeBharat 2026 PS3 · Team CyberSpade `CB26-060`).

- **App Name:** `SkillProof`
- **App ID:** `com.cyberspade.skillproof`
- **Version:** `2.0.0` (`versionCode 4`)
- **Default Mode:** **On-Device (Local)** — runs 100% locally on the phone in Airplane Mode with zero laptop, Wi-Fi, or server needed.

## What Runs Locally On-Device

- `www/local-data.json` (~113.5 KB) — Bundled copy of all 32 skills, 8 roles, 120 learners, 1,680 past attempts, 40 quiz items, 22 EN/HI/KN sample answers, 60 free resources, 6 recruiter queries, and 20 fairness probe rows.
- `www/local-engine.js` — Pure-JS port of the FastAPI backend:
  - 1PL IRT-lite adaptive assessment & anti-cheat signals
  - Blind EN / HI / KN open-answer rubric scorer (`0.0000` probe variance, `22/22` exact match, `MAE = 0.0`)
  - Prerequisite-aware weekly roadmap builder & local CSV export
  - Real pure-JS **HMAC-SHA256** blind credential issuer & tamper verifier (cross-compatible with Python `credentials.py`)
  - Recruiter discovery, fairness audit & on-device AI helper
  - Full persistent Student & Employer Portals (`localStorage`) with demo accounts (`l089@skillproof.demo`, `l019@skillproof.demo`, `recruiter@cyberspade.demo`, `talent@kaveridata.demo`)

## Optional Remote FastAPI Server Mode

Open **Settings → Backend Engine Mode → Remote Server** to point to a laptop server (`uvicorn main:app --host 0.0.0.0 --port 8000`) via `http://10.0.2.2:8000` (emulator), `http://127.0.0.1:8000` (`adb reverse`), or `http://<laptop-ip>:8000` (same Wi-Fi/hotspot) for live Gemini AI or shared SQLite sync.

## Updating Bundled Data or Frontend Assets

```bash
python mobile_app/scripts/bundle-local-data.py
cd mobile_app
npm install
npm run cap:sync
```

## Downloading the APK

Push changes under `mobile_app/` to GitHub (or run **Build SkillProof Android Debug APK** from the **Actions** tab), download the `SkillProof-debug-apk` artifact, unzip, and install `app-debug.apk`.
