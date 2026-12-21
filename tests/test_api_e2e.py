"""End-to-end HTTP tests (FastAPI TestClient) for deployment-critical flows.

Backend-agnostic: runs against an isolated temp SQLite file by default, or against PostgreSQL when
DATABASE_URL is exported (use a THROWAWAY database; the tests register users and create rows).

    python -m unittest discover -s tests -v
    DATABASE_URL=postgresql://... python -m unittest tests.test_api_e2e -v
"""

from __future__ import annotations

import json
import os
import sys
import tempfile
import unittest
import uuid
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import runtime as _runtime  # noqa: E402

# Safety: these tests create users/rows. Never run them against a real PostgreSQL by accident
# (e.g. a DATABASE_URL picked up from .env). Opt in explicitly with SKILLPROOF_ALLOW_PG_TESTS=1.
if _runtime.use_postgres() and os.environ.get("SKILLPROOF_ALLOW_PG_TESTS") != "1":
    raise unittest.SkipTest("DATABASE_URL is set; export SKILLPROOF_ALLOW_PG_TESTS=1 (throwaway DB only) to run.")

import credentials
import db
import engine
import main
import runtime
from fastapi.testclient import TestClient


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


class TestApiEndToEnd(unittest.TestCase):
    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        self._orig_db_path = db.DB_PATH
        self._orig_ready = db._READY_FOR
        db.DB_PATH = Path(self._tmpdir.name) / "e2e.db"
        db._READY_FOR = None
        self.client = TestClient(main.app)

    def tearDown(self) -> None:
        db.DB_PATH = self._orig_db_path
        db._READY_FOR = self._orig_ready
        self._tmpdir.cleanup()

    # -- infrastructure ----------------------------------------------------------------------
    def test_health_frontend_and_static_assets(self) -> None:
        r = self.client.get("/api/health")
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["datasets"]["learners"], 120)
        self.assertIn(body["runtime"]["database_backend"], ("sqlite", "postgres"))
        self.assertNotIn("DATABASE_URL", r.text)
        idx = self.client.get("/")
        self.assertEqual(idx.status_code, 200)
        self.assertIn("text/html", idx.headers["content-type"])
        for asset in ("/static/portal.js",):
            self.assertEqual(self.client.get(asset).status_code, 200, asset)

    def test_no_in_memory_session_store(self) -> None:
        self.assertFalse(hasattr(engine, "_SESSIONS"))

    # -- the complete workflow ---------------------------------------------------------------
    def test_full_workflow_student_assessment_credential_roadmap_employer_application(self) -> None:
        c = self.client
        email = f"e2e-{uuid.uuid4().hex[:8]}@example.test"
        reg = c.post(
            "/api/auth/student/register",
            json={
                "full_name": "E2E Student", "email": email, "password": "Passw0rd!x",
                "college_name": "Test College", "degree_branch": "CSE", "year_of_study": "3",
            },
        )
        self.assertEqual(reg.status_code, 200, reg.text)
        token = reg.json()["token"]
        learner_id = reg.json()["user"]["learner_id"]
        self.assertEqual(c.post("/api/auth/login", json={"email": email, "password": "Passw0rd!x"}).status_code, 200)
        self.assertEqual(c.get("/api/auth/me", headers=_auth(token)).status_code, 200)

        # Adaptive assessment: every call below could land on a different serverless instance.
        st = c.post("/api/assess/start", json={"learner_id": learner_id, "language": "en", "total_questions": 3},
                    headers=_auth(token))
        self.assertEqual(st.status_code, 200, st.text)
        sid, item = st.json()["session_id"], st.json()["item"]
        with db.get_conn() as conn:  # the session lives in the DB, not in process memory
            self.assertEqual(
                conn.execute("SELECT COUNT(*) FROM assessment_sessions WHERE session_id = ?", (sid,)).fetchone()[0], 1
            )
        ds = engine.load_datasets()
        res = None
        for _ in range(3):
            key = str(ds["items_map"][item["item_id"]]["answer_key"])
            res = c.post("/api/assess/next", headers=_auth(token), json={
                "session_id": sid, "item_id": item["item_id"], "answer": key, "seconds_taken": 20})
            self.assertEqual(res.status_code, 200, res.text)
            item = res.json().get("next_item")
        self.assertTrue(res.json()["completed"])
        with db.get_conn() as conn:
            n = conn.execute("SELECT COUNT(*) FROM assessment_records WHERE session_id = ?", (sid,)).fetchone()[0]
        self.assertEqual(n, 1)

        # Open answer attached to the persisted session
        oa = c.post("/api/assess/open", headers=_auth(token), json={
            "learner_id": learner_id, "prompt_id": "P1", "session_id": sid,
            "answer_text": "A loop repeats a block of code while a condition holds, for example iterating a list."})
        self.assertEqual(oa.status_code, 200, oa.text)

        # Credential issue + verify + tamper detection
        cred = c.post("/api/credential/issue", json={"learner_id": learner_id, "session_id": sid})
        self.assertEqual(cred.status_code, 200, cred.text)
        raw = json.dumps(cred.json()["credential"])
        ok = c.post("/api/credential/verify", json={"credential_json": raw}).json()
        self.assertEqual(ok["status"], "VALID")
        bad = c.post("/api/credential/verify", json={"credential_json": raw.replace("a", "b", 1)}).json()
        self.assertNotEqual(bad["status"], "VALID")

        # Roadmap & dashboard & recruiter discovery
        self.assertEqual(c.get("/api/roadmap", params={"learner_id": learner_id, "session_id": sid}).status_code, 200)
        self.assertEqual(c.get("/api/student/dashboard", headers=_auth(token)).status_code, 200)
        disc = c.get("/api/recruiter/discover", params={"query_id": "Q1", "blind": "true"})
        self.assertEqual(disc.status_code, 200, disc.text)
        self.assertGreater(len(disc.json()["candidates"]), 0)

        # Employer posts an opportunity; student applies; employer moves the application along
        emp = c.post("/api/auth/login", json={
            "email": "recruiter@cyberspade.demo", "password": "Employer@123", "expected_role": "employer"})
        self.assertEqual(emp.status_code, 200, emp.text)
        etoken = emp.json()["token"]
        opp = c.post("/api/employer/opportunities", headers=_auth(etoken), json={
            "title": "E2E Role", "description": "End to end test opportunity",
            "required_skills": [{"skill_id": "S01", "min_level": 1}]})
        self.assertEqual(opp.status_code, 200, opp.text)
        opp_id = opp.json().get("opportunity_id") or opp.json().get("opportunity", {}).get("opportunity_id")
        self.assertTrue(opp_id, opp.json())
        ap = c.post("/api/student/apply", headers=_auth(token), json={"opportunity_id": opp_id, "cover_note": "hi"})
        self.assertEqual(ap.status_code, 200, ap.text)
        app_id = ap.json().get("application_id") or ap.json().get("application", {}).get("application_id")
        self.assertTrue(app_id, ap.json())
        self.assertEqual(c.get("/api/student/applications", headers=_auth(token)).status_code, 200)
        up = c.patch(f"/api/employer/applications/{app_id}/status", headers=_auth(etoken),
                     json={"status": "Shortlisted", "feedback_message": "Nice work", "rating": 5})
        self.assertEqual(up.status_code, 200, up.text)
        # Setting "Shortlisted" already created the shortlist row, so a manual duplicate is a clean 409
        sl = c.post("/api/employer/shortlist", headers=_auth(etoken), json={"learner_id": learner_id, "opportunity_id": opp_id})
        self.assertEqual(sl.status_code, 409, sl.text)
        # Moving the stage again goes through the ON CONFLICT ... DO UPDATE upsert path
        up2 = c.patch(f"/api/employer/applications/{app_id}/status", headers=_auth(etoken),
                      json={"status": "Interview stage"})
        self.assertEqual(up2.status_code, 200, up2.text)
        sl_list = c.get("/api/employer/shortlist", headers=_auth(etoken))
        self.assertEqual(sl_list.status_code, 200, sl_list.text)
        # milestone toggle uses the portable upsert (formerly INSERT OR REPLACE)
        for _ in range(2):
            m = c.post("/api/student/milestones/toggle", headers=_auth(token),
                       json={"milestone_key": "S01:r1", "completed": True})
            self.assertEqual(m.status_code, 200, m.text)

    def test_session_survives_a_cold_process(self) -> None:
        """Simulate another serverless instance: nothing but the DB is shared."""
        db.ensure_db_ready()
        s = engine.start_adaptive_session("L001", total_questions=2)
        loaded = engine.get_session(s["session_id"])
        self.assertEqual(loaded["learner_id"], "L001")
        self.assertEqual(loaded["current_item_id"], s["item"]["item_id"])
        self.assertIsNone(engine.get_session("SES-DOESNOTEXIST"))
        with self.assertRaises(ValueError):
            engine.submit_adaptive_answer("SES-DOESNOTEXIST", "X", "a", 5)


class TestSecurityDefaults(unittest.TestCase):
    def test_production_requires_signing_secret(self) -> None:
        with mock.patch.dict(os.environ, {"SKILLPROOF_ENV": "production"}, clear=False):
            os.environ.pop("SKILLPROOF_SECRET", None)
            with self.assertRaises(credentials.SigningSecretError):
                credentials.issue_credential("L001", "J04", "QA Tester", [])
            self.assertFalse(credentials.signing_secret_status()["ok"])
        with mock.patch.dict(os.environ, {"SKILLPROOF_ENV": "production", "SKILLPROOF_SECRET": "short"}):
            with self.assertRaises(credentials.SigningSecretError):
                credentials.issue_credential("L001", "J04", "QA Tester", [])
        with mock.patch.dict(os.environ, {"SKILLPROOF_ENV": "production", "SKILLPROOF_SECRET": "x" * 40}):
            cred = credentials.issue_credential("L001", "J04", "QA Tester", [])
            self.assertEqual(credentials.verify_credential(json.dumps(cred))["status"], "VALID")

    def test_development_keeps_local_fallback(self) -> None:
        with mock.patch.dict(os.environ, {"SKILLPROOF_ENV": "development"}):
            os.environ.pop("SKILLPROOF_SECRET", None)
            credentials.issue_credential("L001", "J04", "QA Tester", [])

    def test_runtime_defaults(self) -> None:
        with mock.patch.dict(os.environ, {"SKILLPROOF_ENV": "production"}):
            os.environ.pop("SKILLPROOF_CORS_ORIGINS", None)
            os.environ.pop("SKILLPROOF_DEMO_MODE", None)
            self.assertEqual(runtime.cors_origins(), [])
            self.assertFalse(runtime.demo_mode())
        with mock.patch.dict(os.environ, {"SKILLPROOF_ENV": "development"}):
            os.environ.pop("SKILLPROOF_CORS_ORIGINS", None)
            os.environ.pop("SKILLPROOF_DEMO_MODE", None)
            self.assertEqual(runtime.cors_origins(), ["*"])
            self.assertTrue(runtime.demo_mode())

    def test_sqlite_path_on_vercel_is_tmp(self) -> None:
        with mock.patch.object(runtime, "ON_VERCEL", True):
            os.environ.pop("SKILLPROOF_DB_PATH", None)
            self.assertEqual(str(runtime.sqlite_path()), "/tmp/skillproof.db")


class TestPostgresTranslation(unittest.TestCase):
    def test_sql_translation(self) -> None:
        t = db._to_pg_sql
        self.assertEqual(t("SELECT * FROM x WHERE a = ? AND b LIKE 'U%' AND c = '?'", True),
                         "SELECT * FROM x WHERE a = %s AND b LIKE 'U%%' AND c = '?'")
        self.assertEqual(t("INSERT OR IGNORE INTO x (a) VALUES (?)", True),
                         "INSERT INTO x (a) VALUES (%s) ON CONFLICT DO NOTHING")
        self.assertEqual(t("SELECT COUNT(*) FROM x WHERE a LIKE 'U%'", False), "SELECT COUNT(*) FROM x WHERE a LIKE 'U%'")
        with self.assertRaises(ValueError):
            t("INSERT OR REPLACE INTO x VALUES (?)", True)

    def test_row_behaves_like_sqlite_row(self) -> None:
        r = db.Row((1, "a"), ("n", "s"))
        self.assertEqual((r[0], r["s"], r.keys(), dict(r)), (1, "a", ["n", "s"], {"n": 1, "s": "a"}))


if __name__ == "__main__":
    unittest.main()
