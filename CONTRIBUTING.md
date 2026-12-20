# Contributing to SkillProof

Thank you for helping improve SkillProof! Please review these guidelines before opening a pull request.

## Local Setup

```powershell
py -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
Copy-Item .env.example .env   # Optional: add GEMINI_API_KEY for live Ask AI
.\.venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8000
```

## Non-Negotiable Project Guardrails

1. **Keep the mock kit immutable:** Do not modify files inside `skills/`, `jobs/`, `learners/`, `items/`, `answers/`, `resources/`, `employers/`, or `fairness/`.
2. **Protect scorer blindness:** `engine.score_open_answer()` must never accept `name`, `gender`, `college_tier`, `marks_percent`, or `home_language`. Keep `probe_pairs.csv` variance at **`0.0000`**.
3. **Protect credential blindness:** Never populate `assessment_language` from `home_language`, and never inject demographic fields into `credentials.py` payloads.
4. **No secrets in Git:** Never commit `.env`, API keys, demo passwords, or SQLite runtime files (`*.db`, `*.db-wal`, `*.db-shm`).
5. **Preserve offline & 2G reliability:** Avoid external CDN scripts/fonts. Any new visual FX, shadows, or 3D transforms must be disabled under `body[data-low-data="true"]`.
6. **Preserve Android wrapper hooks:** Keep the viewport meta tag, `/static/styles.css`, and `/static/app.js` references intact in `static/index.html`. After editing `static/`, run `node mobile_app/scripts/sync-www.mjs` to refresh `mobile_app/www/`.
7. **Keep Ask AI isolated:** `ai_assistant.py` is a companion helper only. Never route official skill scoring, credential signing, or PII/demographic attributes to an external LLM.

## Testing Before Opening a PR

Run the automated test suite (uses an isolated temporary SQLite database):

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Confirm all tests pass and verify syntax for modified Python modules:

```powershell
.\.venv\Scripts\python.exe -m py_compile main.py engine.py credentials.py fairness_audit.py db.py auth.py portal_routes.py ai_assistant.py
```

## Commit Style

Use concise Conventional Commit messages, e.g.:
- `feat: add regional rubric coverage for Tamil`
- `fix: keep 2G mode flat on mobile comparison modal`
- `docs: update API route count in ARCHITECTURE.md`
