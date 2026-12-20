# SkillProof: Where Ability Waits to Be Seen

**CodeBharat 2026 Phase 2 · Problem Statement 3 · Team CyberSpade (`CB26-060`)**

SkillProof is an **offline-ready, blind, multilingual skill verification and hiring platform** built on FastAPI, SQLite, and a zero-build responsive web frontend (plus a Capacitor Android wrapper in [`mobile_app/`](mobile_app/)). It pairs a light, Dribbble-grade SaaS workspace and interactive 3D shield hero with observed task proof, prerequisite-aware low-data learning roadmaps, tamper-resistant HMAC-SHA256 credentials, a full Student ↔ Employer hiring workflow, and an optional **Ask AI** companion powered by **LangChain + Google Gemini**.

[Architecture](ARCHITECTURE.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Code of Conduct](CODE_OF_CONDUCT.md) · [License](LICENSE)

---

## Key Highlights & Verified Metrics

| Metric | Result |
| :--- | :--- |
| Fairness probe variance (`fairness/probe_pairs.csv`, 20 rows, `PR01`-`PR05`) | **`0.0000`** (`5/5` identical across gender, college tier, home language) |
| Multilingual open-answer calibration (`answers/sample_answers.csv`, 22 rows) | **`22/22` exact match (`100.0%`, MAE `0.0`)** - EN `16/16`, HI `3/3`, KN `3/3` |
| Protected fields passed into open-answer scorer | **`0`** (`score_open_answer(answer_text, prompt_id, language)`) |
| Hidden talent inside mock kit (120 learners) | **`29 / 66` Tier-3 learners beat the Tier-1 average `θ` (`-0.04`)** |
| External CDN dependencies in web UI | **`0`** (local vendored Chart.js + automatic inline-SVG chart fallback) |
| Additional third-party auth/DB packages | **`0`** (stdlib `sqlite3`, salted `hashlib.scrypt`, `hmac`, `secrets`) |
| Automated unit tests (`tests/test_skillproof.py`) | **`8/8` passing** (isolated temporary SQLite DB) |

---

## Quick Start

```powershell
# 1. Create and activate venv (use `py` on Windows if `python` points to Store stub)
py -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt

# 2. (Optional) Enable live Google Gemini in the "Ask AI" widget
Copy-Item .env.example .env
# Then add your free Google AI Studio key to GEMINI_API_KEY in .env

# 3. Run SkillProof (LAN/mobile accessible with CORS enabled)
.\.venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8000
```

- **Web App:** `http://localhost:8000`
- **OpenAPI / Swagger Docs:** `http://localhost:8000/docs`
- **2G / Low-Data Mode:** Persistent header toggle collapses the `220vh` 3D hero track, strips gradients/shadows/3D transforms/blur, and prioritizes `data_use == 'low'` learning resources.
- **Ask AI Companion:** Floating bottom-right button powered by LangChain + `gemini-3.5-flash-lite` when `GEMINI_API_KEY` is configured in `.env`, with an honest grounded offline helper fallback when no key or internet connection is available.

---

## Demo Accounts (Seeded Automatically on First Boot)

| Role | Email | Notes |
| :--- | :--- | :--- |
| **Student** | `l089@skillproof.demo` | Tier 3 · Kannada · 63.6% marks · **93% proven accuracy** |
| **Student** | `l019@skillproof.demo` | Tier 3 · Hindi · 53.7% marks · **86% proven accuracy** |
| **Employer** | `recruiter@cyberspade.demo` | CyberSpade Tech · Hubballi / Remote |
| **Employer** | `talent@kaveridata.demo` | Kaveri Data Labs · Bengaluru / Hybrid |

Local demo account passwords are omitted from this repository. Use the **Register** tab to create your own account, or check your local setup notes / `db.py` seeding configuration. Newly registered students (`U001+`) enter the same shared SQLite directory as `L001`-`L120`.

> **Security & offline disclosure:** Passwords use salted `hashlib.scrypt` (`N=16384, r=8, p=1`), sessions store only SHA-256 token hashes in SQLite, and **Forgot Password** displays a 6-digit hashed demo reset code on screen because no SMTP mail server is configured offline. For production signing, set `SKILLPROOF_SECRET` (defaults to a local demo key so credentials remain verifiable across restarts).

---

## Platform Modes

1. **3D Scroll Landing Page** - Minimalist top navbar (`Assessment`, `Roadmap`, `Credentials`, `Fairness Audit`, `2G Mode`, `Skip to App`), interactive `preserve-3d` crystal shield cutout (`static/media/skillproof_shield_cutout.png`) with drag-to-orbit, orbital rings, depth particles, and scroll-linked parallax, followed by live cohort proof metrics, 4-step workflow, and Student/Employer entry cards.
2. **Student Portal** - *My Profile* (academic details, projects, GitHub, certifications, achievements, self-reported skills), *My Skills* (self-reported vs. verified), *Adaptive Assessment* (EN/HI/KN quiz + open prompt + history), *My Growth* (growth chart, gaps, roadmap with persistent milestone checkoffs, blind credential download), *Opportunities*, *Applications* tracker, and *Feedback* inbox.
3. **Employer Portal** - *Overview* KPIs, *Create Opportunity*, *Discover Students* (search, skill/project filters, **Blind Screening ON** default stripping college/marks at API level), *Shortlisted Candidates* (stage, evidence, remove, **2-4 candidate side-by-side compare**), *Applications & Profile*, and *Candidate Profile Modal*.
4. **5-Module Verification Lab** -
   - **View 1: Assess** - IRT-lite adaptive challenge + anti-cheat timing/originality flags + explainable EN/HI/KN open-answer scorer.
   - **View 2: Gap Map** - Prerequisite-aware DFS topological roadmap + low-data resource ranking + CSV download.
   - **View 3: Certify** - Dark navy 3D holographic blind HMAC-SHA256 badge, 1-click JSON export, Copy, Print (`@media print`), and live **Simulate Tampering** shake/alert.
   - **View 4: Discover** - Preset recruiter queries (`Q1`-`Q6`), blind screening toggle, and chronological growth chart with a flat `Role Target` benchmark line.
   - **View 5: Fairness** - Live audit of `probe_pairs.csv` (`0.0000` variance), `sample_answers.csv` calibration table, CSV export, and **Unproven Talent Quadrant** scatter plot (`Marks % vs. θ`).
5. **Ask AI Companion** - Floating LangChain + Google Gemini (`gemini-3.5-flash-lite`) helper widget with zero PII/protected fields sent to the LLM, quick prompt chips, and honest offline fallback.

---

## Language Coverage (All 22 Eighth Schedule Languages + English)

UI navigation labels support all 22 Eighth Schedule languages + English; **calibrated 0-4 open-answer scoring** is transparently scoped to **English, Hindi, and Kannada**.

| Tier | Languages | Coverage |
| :--- | :--- | :--- |
| **Full UI + Calibrated Scorer (3)** | English (`en`), हिन्दी (`hi`), ಕನ್ನಡ (`kn`) | `387` unique UI & placeholder entries + dynamic rules + calibrated 0-4 rubric scorer |
| **Regional Core UI Packs (10)** | `ta`, `te`, `ml`, `mr`, `bn`, `gu`, `pa`, `or`, `as`, `ur` (RTL) | `65` core nav/hero/auth/tab/CTA/status phrases; honest English fallback for remaining labels |
| **Starter Packs (10)** | `sa`, `mai`, `kok`, `ne`, `mni`, `brx`, `doi`, `sat`, `ks` (RTL), `sd` (RTL) | Essential nav/hero/auth/CTA labels; honest English fallback for remaining labels |

---

## Project Architecture

```text
├── main.py                  # FastAPI app, CORS, static mount, Lab + Ask AI routes (17 routes)
├── portal_routes.py         # /api/public/*, /auth/*, /student/*, /employer/* (29 routes)
├── engine.py                # Mock-kit + SQLite loader, IRT-lite, EN/HI/KN scorer, roadmap, discovery
├── credentials.py           # Blind HMAC-SHA256 issuer (strict allow-list) & constant-time verifier
├── fairness_audit.py        # Probe-pair invariance (0.00 var), calibration & 120-learner analytics
├── ai_assistant.py          # LangChain + Google Gemini free-tier assistant + honest offline fallback
├── db.py                    # Shared SQLite WAL schema (12 tables) & idempotent mock-kit seeding
├── auth.py                  # Salted scrypt hashing, SHA-256 session tokens & RBAC guards
├── .env.example             # Template for optional GEMINI_API_KEY, GEMINI_MODEL, SKILLPROOF_SECRET
├── static/
│   ├── index.html           # 3D Hero, Landing, Auth, Student/Employer Portals & 5-Module Lab SPA
│   ├── styles.css           # Light SaaS design system, 3D hero/badge, 2G mode, responsive, @media print
│   ├── hero3d.js            # Local preserve-3d scroll + drag-orbit + particle engine (zero CDNs)
│   ├── app.js               # 5-Module Lab logic + local Chart.js / SVG fallbacks + Web Speech API
│   ├── portal.js            # Landing, Auth, Student & Employer portal logic
│   ├── ai_widget.js         # Isolated floating "Ask AI" drawer with safe markdown-lite rendering
│   ├── i18n_india.js        # All 22 scheduled Indian languages + English registry & starter packs
│   ├── i18n.js              # WeakMap + MutationObserver translator & full EN/HI/KN dictionary
│   ├── manifest.json        # Offline-capable PWA manifest
│   ├── media/               # Local hero backdrop & alpha-transparent 3D shield cutout PNG
│   └── vendor/              # Locally vendored chart.umd.min.js
├── mobile_app/              # Standalone Capacitor Android wrapper + sync-www.mjs
├── tests/test_skillproof.py # Automated stdlib unittest suite (isolated temp SQLite DB)
└── .github/                 # CI workflow, Android APK workflow, PR & Issue templates
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for equations, database schema, RBAC matrix, and full endpoint tables.

---

## Automated Tests

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Covers scorer signature purity, `0.00` probe-pair variance, `22/22` calibration, blind credential allow-list & tamper detection, adaptive `<3s` anti-cheat flags, roadmap topological sorting & weekly-hour caps, blind recruiter discovery, and the full student-to-employer RBAC journey against a temporary SQLite database.

---

## Mock Kit & Android Wrapper Notes

- All mock-kit CSV/JSON/MD files (`skills/`, `jobs/`, `learners/`, `items/`, `answers/`, `resources/`, `employers/`, `fairness/`) contain fictional data only and remain unmodified.
- Note: `answers/sample_answers.csv` contains **22 rows** (`A001`-`A022`); SkillProof dynamically reports the exact count on disk (`22`).
- After editing files in `static/`, run `node mobile_app/scripts/sync-www.mjs` to refresh `mobile_app/www/` for the Android APK workflow.
- Local `.env` and SQLite runtime files (`*.db*`) are gitignored and should never be committed.
