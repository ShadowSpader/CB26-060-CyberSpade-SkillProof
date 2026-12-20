# Changelog

All notable changes to SkillProof are documented in this file.

## [2.0.0] - 2026-12-20

### Added
- **Light-Themed 3D Scroll Hero (`static/hero3d.js`, `static/media/`):** Minimalist top navbar (`Assessment`, `Roadmap`, `Credentials`, `Fairness Audit`, `2G Mode`, `Skip to App`) paired with a `220vh` sticky `preserve-3d` shield stage using a clean alpha-transparent cutout (`skillproof_shield_cutout.png`, `728 KB`), drag-to-orbit, counter-rotating 3D orbital rings, positive-Z floating chips, and a perspective-projected 3D particle canvas.
- **Ask AI Companion (`ai_assistant.py`, `static/ai_widget.js`, `.env.example`):** Floating chat drawer integrated via **LangChain + Google Gemini (`gemini-3.5-flash-lite`)** with `GET /api/ai/status`, `POST /api/ai/ask`, zero PII/protected fields sent to the LLM, and honest grounded offline fallback.
- **GitHub Repository Suite:** Added `ARCHITECTURE.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`, `LICENSE`, CI workflow (`.github/workflows/ci.yml`), PR template, and issue templates.

### Changed
- **Unified Light SaaS UI Across Views 1-5 (`static/styles.css`, `static/app.js`):** Soft `#F8FAFC` canvas, pure `#FFFFFF` elevated cards (`#E2E8F0` border, `16px` radius), tight-tracked headings, `tabular-nums`, segmented pill tab bar, semantic teal/amber/rose pills, light-tuned Chart.js and inline-SVG fallbacks, while keeping View 3's `#0F172A` dark navy 3D holographic badge card.
- **Language Clarity & Navbar Fit:** Clarified hero subtitle to distinguish 23 UI language packs from calibrated 0-4 EN/HI/KN scoring; fixed `English (English)` label to `English`; tightened landing navbar so `Skip to App` fits cleanly across laptop viewports; expanded `static/i18n.js` to `387` unique entries.
- **Copy & Hygiene:** Removed demo account passwords from `README.md` and replaced all em dashes across UI, translations, docs, and Python source files with natural punctuation.

## [1.1.0] - 2026-12-20

### Added
- Enabled FastAPI `CORSMiddleware` (`allow_origins=["*"]`) for live LAN/mobile access.
- Added standalone Capacitor Android wrapper (`mobile_app/`) and `.github/workflows/build-android-apk.yml`.
- Added automated `tests/test_skillproof.py` (`8/8` tests on isolated temp SQLite DB) and `static/manifest.json`.

## [1.0.0] - 2026-12-19 (`web-v1-stable`)

### Added
- Complete Student & Employer Portals (`db.py`, `auth.py`, `portal_routes.py`, `static/portal.js`) sharing SQLite WAL storage seeded with all 120 learners (`L001`-`L120`).
- All 22 Eighth Schedule Indian languages + English registry (`static/i18n_india.js`, `static/i18n.js`, automatic RTL for `ur`, `ks`, `sd`).
- Core 5-Module Lab (`engine.py`, `credentials.py`, `fairness_audit.py`, `main.py`, `static/app.js`): IRT-lite adaptive quiz, blind EN/HI/KN scorer (`0.0000` variance, `22/22` calibration), DFS prerequisite roadmaps, HMAC-SHA256 blind badge with 3D tilt & tamper shake, blind recruiter discovery (`Q1`-`Q6`) with flat `Role Target` growth chart, and Unproven Talent Quadrant scatter plot.
- Locally vendored `static/vendor/chart.umd.min.js` + automatic inline-SVG chart fallback (zero external CDNs).
