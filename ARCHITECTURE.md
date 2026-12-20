# SkillProof Architecture

Technical reference for **SkillProof** (CodeBharat 2026 Phase 2 · Problem Statement 3 · Team CyberSpade `CB26-060`).

## 1. High-Level System Diagram

```mermaid
flowchart LR
  subgraph Client["Client Layer (Zero Build, 0 CDNs)"]
    SPA["static/index.html + styles.css"]
    Hero["hero3d.js (preserve-3d + canvas)"]
    Lab["app.js (Views 1-5 + Chart.js/SVG)"]
    Portal["portal.js (Landing/Auth/Student/Employer)"]
    I18n["i18n.js + i18n_india.js (23 langs, RTL)"]
    AIW["ai_widget.js (Ask AI Drawer)"]
    Mob["mobile_app/ (Capacitor Android)"]
  end

  subgraph API["FastAPI Gateway"]
    Main["main.py (17 routes + CORS)"]
    PR["portal_routes.py (29 routes)"]
    Auth["auth.py (scrypt + SHA-256 + RBAC)"]
  end

  subgraph Core["Core Offline Engines"]
    Eng["engine.py (IRT-lite, Scorer, Roadmap, Discovery)"]
    Cred["credentials.py (HMAC-SHA256 Blind Issuer/Verifier)"]
    Fair["fairness_audit.py (Probe Variance & Calibration)"]
    AI["ai_assistant.py (LangChain + Gemini / Fallback)"]
  end

  subgraph Data["Storage Layer"]
    DB["db.py -> skillproof.db (SQLite WAL, 12 tables)"]
    Kit["Mock Kit CSV/JSON/MD (Read-Only)"]
  end

  Client --> Main
  Client --> PR
  PR --> Auth
  Main --> Eng
  Main --> Cred
  Main --> Fair
  Main --> AI
  PR --> DB
  PR --> Eng
  Eng --> Kit
  Eng --> DB
  Fair --> Eng
  Fair --> Kit
```

## 2. Core Algorithmic Modules

### 2.1 IRT-Lite Adaptive Assessment (`engine.py`)
- **Baseline fit:** 1PL Rasch model `P(correct | θ, b) = σ(θ - b)` estimated via 12-iteration Newton-Raphson with prior `N(0, 1.7)` over `learners/past_attempts.csv` (`1,680` attempts across `120` learners).
- **Cold-start session init:** `θ₀ = clamp(0.4 × θ_baseline, -1.0, +1.0)`.
- **Item selection:** Alternates Python `predict_output` (`I001`-`I025`) and `mcq` (`I026`-`I040`), minimizing `|b - θ| - 0.18(role_match) + 0.25(skill_repeat)`. MCQ options use deterministic MD5 shuffling.
- **Stepping update:** `θ_new = clamp(θ + 0.85 × (r - σ(θ - b)), -2.2, +2.4)` where `r ∈ {0, 1}`.
- **Level thresholds (`theta_to_level`):** `L0 < -1.15`, `L1 < -0.35`, `L2 < 0.55`, `L3 < 1.45`, `L4 >= 1.45`.
- **Small-sample blending:** `w = min(1, n/4)`, `θ_blended = w·θ_skill + (1-w)·θ_global`.
- **Anti-cheat signals:** Flags `<3.0s` (critical `FLAGGED`), `<6.0s` (warning `REVIEW`), textbook jargon dumps without analogy, team-only claims lacking personal ownership, and claimed-vs-proven gaps (`<= L1`).

### 2.2 Blind Multilingual Open-Answer Scorer (`engine.py`)
- **Pure blind signature:** `score_open_answer(answer_text, prompt_id, language)` cannot accept `name`, `gender`, `college_tier`, `marks_percent`, or `home_language`.
- **Script detection:** Devanagari (`\u0900-\u097F`) -> `hi`, Kannada (`\u0C80-\u0CFF`) -> `kn`, default -> `en`.
- **Prompt rubrics (`P1`, `P2`, `P3`):** Concept extractors map reasoning, analogies, trade-offs, diagnostic splits, personal ownership, bugs, fixes, and testing to levels `0`-`4` plus plain-English reason bullets.
- **Verified results:** `0.0000` variance across all 20 rows (`PR01`-`PR05`) of `fairness/probe_pairs.csv`; `22/22` (`100.0%`, MAE `0.0`) exact match across `answers/sample_answers.csv` (EN `16/16`, HI `3/3`, KN `3/3`).

### 2.3 Prerequisite-Aware Gap Map & Roadmap (`engine.py`)
- **Ordering:** `_expand_and_toposort()` expands transitive prerequisites from `skills/taxonomy.csv` (`32` skills) using DFS so foundational skills (min `L1`) appear first.
- **Priority ranking:** Sorts `resources/free_resources.csv` (`60` rows) by `(data_pen, lang_pen, format_pen, level_pen, minutes)`, auto-enabling low-data non-video ranking when connectivity is `patchy` or `daily data limit`, or when `2G / Low-Data Mode` is ON.
- **Capacity packing:** Packs tasks into weeks `<= weekly_hours_available × 60m` (splits oversized single items into `Part k/N`).
- **Honest gap fallbacks:** Skills `S02`, `S26`, and `S28` have zero rows in `free_resources.csv` and receive labelled `self-practice (generated)` offline milestones.

### 2.4 Blind HMAC-SHA256 Credentials (`credentials.py`)
- **Strict allow-list:** Explicitly omits `college_name`, `college_tier`, `marks_percent`, `gender`, `home_language`, and `first_name`.
- **Language allow-list:** `assessment_language` accepts only `"English"`, `"Hindi"`, `"Kannada"`, or `"Not Assessed"` (ignores deprecated `preferred_language` kwarg).
- **Canonical signing:** `json.dumps(payload, sort_keys=True, separators=(',', ':'), ensure_ascii=False)` signed with `hmac.new(secret, bytes, hashlib.sha256)`.
- **Verification:** Constant-time `hmac.compare_digest()` plus injected-proxy rejection returns `VALID`, `TAMPERED` (even for a 1-character change), or `INVALID`.

### 2.5 Companion Ask AI (`ai_assistant.py`)
- Uses `langchain_google_genai.ChatGoogleGenerativeAI` (`gemini-3.5-flash-lite` default) piped from `ChatPromptTemplate`.
- Reads `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) from environment or gitignored `.env` via stdlib parser.
- Strictly companion Q&A: never modifies skill scores, credentials, or fairness metrics, and never sends PII or demographic attributes to the LLM.
- Falls back honestly to a grounded local SkillProof helper (`provider: "offline_fallback"`) when offline, unconfigured, or rate-limited.

## 3. Shared SQLite Database (`db.py`, 12 Tables, WAL Mode)

| Table | Purpose & Key Constraints |
| :--- | :--- |
| `users` | Accounts (`role IN ('student', 'employer')`), unique email, `scrypt` hash |
| `auth_sessions` | SHA-256 token hash, user FK, 7-day expiry |
| `password_resets` | Single-use SHA-256 hashed 6-digit OTP, 20-min expiry |
| `student_profiles` | Academic info, links, projects, certs, self-reported skills (120 seeds + `U001+`) |
| `employer_profiles` | Company name, designation, website, location |
| `verified_skills` | PK `(learner_id, skill_id)`; written strictly by assessment routes |
| `assessment_records` | Audit log for adaptive quizzes and open-answer evaluations |
| `completed_milestones` | PK `(user_id, milestone_key)` for persistent roadmap checkoffs |
| `opportunities` | Employer-created roles (`status IN ('active', 'closed')`) |
| `applications` | `UNIQUE(opportunity_id, student_user_id)` prevents duplicate applies |
| `shortlists` | `UNIQUE(employer_user_id, learner_id, opportunity_key)` prevents duplicates |
| `employer_feedback` | Employer ratings and coaching notes tied to learners/applications |

## 4. Role-Based Access Control (RBAC)

| Action | Student | Employer | Guard |
| :--- | :---: | :---: | :--- |
| Edit own profile & self-reported skills | Allowed | Denied (`403`) | `require_student` |
| Direct edit to `verified_skills` / `assessment_records` | Denied | Denied (`403`) | Assessment routes only |
| Create opps, shortlist, compare, update status | Denied (`403`) | Allowed | `require_employer` |
| Blind student discovery (`blind=true`) | N/A | Redacted API payload | Omits name, gender, tier, marks |

## 5. REST API Surface (46 Total Endpoints)

- **Lab & Core (`main.py`, 17 routes):** `GET /`, `GET /api/health`, `GET /api/meta`, `GET /api/learners`, `GET /api/learners/{learner_id}`, `POST /api/assess/start`, `POST /api/assess/next`, `POST /api/assess/open`, `GET /api/roadmap`, `GET /api/roadmap/csv`, `POST /api/credential/issue`, `POST /api/credential/verify`, `GET /api/recruiter/discover`, `GET /api/fairness/run`, `GET /api/fairness/csv`, `GET /api/ai/status`, `POST /api/ai/ask`.
- **Portals & Auth (`portal_routes.py`, 29 routes):** `GET /api/public/summary`, `/api/auth/*` (7 routes), `/api/student/*` (7 routes), `/api/employer/*` (14 routes).

Interactive Swagger docs are available at `http://localhost:8000/docs` when running locally.
