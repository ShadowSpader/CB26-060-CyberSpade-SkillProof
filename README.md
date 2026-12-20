# SkillProof — Where Ability Waits to Be Seen

**CodeBharat 2026 Phase 2 · Problem Statement 3 · Team CyberSpade (`CB26-060`)**

SkillProof is an **offline-ready, blind, multilingual skill verification and hiring platform** built on FastAPI, SQLite, and a zero-build responsive web frontend (plus a Capacitor Android wrapper in [`mobile_app/`](mobile_app/)). It replaces college-tier and marks cutoffs with observed task proof, prerequisite-aware low-data learning roadmaps, tamper-resistant HMAC-SHA256 credentials, and a complete Student ↔ Employer hiring workflow.

---

## Key Highlights & Verified Metrics

| Metric | Result |
| :--- | :--- |
| Fairness probe variance (`fairness/probe_pairs.csv`, 20 rows, `PR01`–`PR05`) | **`0.0000`** (`5/5` identical across gender, college tier, home language) |
| Multilingual open-answer calibration (`answers/sample_answers.csv`, 22 rows) | **`22/22` exact match (`100.0%`, MAE `0.0`)** — EN `16/16`, HI `3/3`, KN `3/3` |
| Protected fields passed into open-answer scorer | **`0`** (`score_open_answer(answer_text, prompt_id, language)`) |
| Hidden talent inside mock kit (120 learners) | **`29 / 66` Tier-3 learners beat the Tier-1 average `θ`** |
| External CDN dependencies in web UI | **`0`** (local vendored Chart.js + automatic inline-SVG chart fallback) |
| Additional third-party auth/DB packages | **`0`** (stdlib `sqlite3`, salted `hashlib.scrypt`, `hmac`, `secrets`) |

---

## Quick Start (1 Command)

```powershell
# 1. Create and activate venv (use `py` on Windows if `python` points to Store stub)
py -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt

# 2. Run SkillProof (LAN/mobile accessible with CORS enabled)
.\.venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8000
```

- **Web App:** `http://localhost:8000`
- **OpenAPI / Swagger Docs:** `http://localhost:8000/docs`
- **2G / Low-Data Mode:** Persistent header toggle strips gradients/shadows/3D transforms and prioritizes `data_use == 'low'` learning resources.

---

## Demo Accounts (Seeded Automatically on First Boot)

| Role | Email | Notes |
| :--- | :--- | :--- |
| **Student** | `l089@skillproof.demo` | Tier 3 · Kannada · 63.6% marks · **93% proven accuracy** |
| **Student** | `l019@skillproof.demo` | Tier 3 · Hindi · 53.7% marks · **86% proven accuracy** |
| **Employer** | `recruiter@cyberspade.demo` | CyberSpade Tech · Hubballi / Remote |
| **Employer** | `talent@kaveridata.demo` | Kaveri Data Labs · Bengaluru / Hybrid |

Local demo account passwords are omitted from this README — use the **Register** tab to create your own account, or check your local setup notes / `db.py` seeding configuration. New students and employers can also register fresh accounts; registered students (`U001+`) enter the same shared SQLite directory as `L001`–`L120`.

> **Security & offline disclosure:** Passwords use salted `hashlib.scrypt` (`N=16384, r=8, p=1`), sessions store only SHA-256 token hashes in SQLite, and **Forgot Password** displays a 6-digit hashed demo reset code on screen because no SMTP mail server is configured offline. For production signing, set the `SKILLPROOF_SECRET` environment variable (defaults to a local demo key so credentials remain verifiable across restarts).

---

## Platform Modes

1. **Landing Page** — Story hero, live DB counters, *How SkillProof Works*, Student & Employer benefits, separate logins, and 5-Module Lab entry.
2. **Student Portal** — *My Profile* (personal, college, projects, GitHub, certifications, achievements, self-reported skills), *My Skills* (self-reported vs. verified), *Adaptive Assessment* (EN/HI/KN quiz + open prompt + history), *My Growth* (growth chart, gaps, roadmap with persistent milestone checkoffs, blind credential download), *Opportunities*, *Applications* tracker, and *Feedback* inbox.
3. **Employer Portal** — *Overview* KPIs, *Create Opportunity*, *Discover Students* (search, skill/project filters, **Blind Screening ON** default stripping college/marks at API level), *Shortlisted Candidates* (stage, evidence, remove, **2–4 candidate side-by-side compare**), *Applications & Profile*, and *Candidate Profile Modal*.
4. **5-Module Verification Lab** — (1) Adaptive Assessment + Explainable Scorer, (2) Prerequisite-Aware Gap Map & Week-by-Week Roadmap + CSV download, (3) Portable Blind HMAC-SHA256 Credential (Pure CSS 3D tilt, holographic sheen, red 3D tamper shake, Copy JSON, Print Badge), (4) Recruiter Discovery (`Q1`–`Q6`) + flat `Role Target` benchmark growth chart, (5) Bias, Fairness & Calibration Audit + **Unproven Talent Quadrant** scatter plot (`Marks % vs. θ`).

---

## Language Coverage (All 22 Eighth Schedule Languages + English)

| Tier | Languages | Coverage |
| :--- | :--- | :--- |
| **Full UI + Calibrated Scorer (3)** | English (`en`), हिन्दी (`hi`), ಕನ್ನಡ (`kn`) | 349 UI & placeholder entries + 18 dynamic rules + calibrated 0–4 rubric scorer |
| **Regional Core UI Packs (10)** | `ta`, `te`, `ml`, `mr`, `bn`, `gu`, `pa`, `or`, `as`, `ur` (RTL) | 65 core nav/hero/auth/tab/CTA/status phrases; honest English fallback for remaining labels |
| **Starter Packs (10)** | `sa`, `mai`, `kok`, `ne`, `mni`, `brx`, `doi`, `sat`, `ks` (RTL), `sd` (RTL) | Essential nav/hero/auth/CTA labels; honest English fallback for remaining labels |

---

## Project Architecture

```text
├── main.py                # FastAPI app, CORS, static mount, /api/assess, /api/roadmap, /api/credential, /api/fairness
├── engine.py              # Mock-kit + SQLite learner loader, IRT-lite engine, EN/HI/KN scorer, roadmap, discovery
├── credentials.py         # Blind HMAC-SHA256 issuer (strict English/Hindi/Kannada/Not Assessed allow-list) & verifier
├── fairness_audit.py      # Probe-pair invariance (0.00 var), calibration audit & 120-learner cohort analytics
├── db.py                  # Shared SQLite schema, WAL mode, idempotent seeding of mock kit & demo portals
├── auth.py                # Salted scrypt hashing, SHA-256 session tokens, RBAC guards
├── portal_routes.py       # /api/public/*, /api/auth/*, /api/student/*, /api/employer/*
├── static/
│   ├── index.html         # Landing, Auth, Student Portal, Employer Portal & 5-Module Lab SPA
│   ├── styles.css         # Offline SaaS design system, 3D badge tilt/sheen/shake, mobile bottom nav, @media print
│   ├── app.js             # 5-Module Lab logic + local Chart.js / SVG fallbacks + Web Speech API
│   ├── portal.js          # Landing, Auth, Student & Employer portal logic
│   ├── i18n_india.js      # All 22 scheduled Indian languages + English registry & regional/starter packs
│   ├── i18n.js            # WeakMap + MutationObserver translator & full EN/HI/KN dictionary
│   ├── manifest.json      # Offline-capable PWA manifest
│   └── vendor/            # Locally vendored chart.umd.min.js
├── mobile_app/            # Standalone Capacitor Android wrapper + sync script (npm script sync-www.mjs)
└── tests/test_skillproof.py  # Automated stdlib unittest suite (isolated temp SQLite DB)
```

---

## Automated Tests

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Covers scorer signature purity, `0.00` probe-pair variance, `22/22` calibration, blind credential allow-list & tamper detection, adaptive `<3s` anti-cheat flags, roadmap topological sorting & weekly-hour caps, blind recruiter discovery, and the full student-to-employer RBAC journey against a temporary SQLite database.

---

## Mock Kit & Android Wrapper Notes

- All mock-kit CSV/JSON/MD files (`skills/`, `jobs/`, `learners/`, `items/`, `answers/`, `resources/`, `employers/`, `fairness/`) contain fictional data only and remain unmodified.
- Note: `answers/sample_answers.csv` contains **22 rows** (`A001`–`A022`); SkillProof dynamically reports the exact count on disk (`22`).
- After editing files in `static/`, run `node mobile_app/scripts/sync-www.mjs` to refresh `mobile_app/www/` for the Android APK workflow.
