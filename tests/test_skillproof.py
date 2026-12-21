"""Automated regression & security test suite for SkillProof (CB26-060).

Uses only Python's standard library `unittest` (zero extra dependencies) and
runs portal/RBAC tests against an isolated temporary SQLite database so
`skillproof.db` is never polluted.

Run with:
    .\\.venv\\Scripts\\python.exe -m unittest discover -s tests -v
"""

from __future__ import annotations

import inspect
import os
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import runtime as _runtime  # noqa: E402

# Safety: these tests create users/rows. Never run them against a real PostgreSQL by accident
# (e.g. a DATABASE_URL picked up from .env). Opt in explicitly with SKILLPROOF_ALLOW_PG_TESTS=1.
if _runtime.use_postgres() and os.environ.get("SKILLPROOF_ALLOW_PG_TESTS") != "1":
    raise unittest.SkipTest("DATABASE_URL is set; export SKILLPROOF_ALLOW_PG_TESTS=1 (throwaway DB only) to run.")

import db
import main
import portal_routes
from credentials import issue_credential, verify_credential
from engine import (
    build_roadmap,
    discover_learners,
    load_datasets,
    record_open_answer_in_session,
    score_open_answer,
    start_adaptive_session,
    submit_adaptive_answer,
)
from fairness_audit import run_fairness_audit
from fastapi import HTTPException


class TestFairnessAndScorer(unittest.TestCase):
    def test_scorer_signature_excludes_protected_attributes(self) -> None:
        params = list(inspect.signature(score_open_answer).parameters.keys())
        self.assertEqual(params, ["answer_text", "prompt_id", "language"])
        for banned in ("name", "first_name", "gender", "college_tier", "marks_percent", "home_language"):
            self.assertNotIn(banned, params)

    def test_probe_pairs_zero_variance_and_calibration(self) -> None:
        audit = run_fairness_audit()
        self.assertEqual(audit["probe_total_rows"], 20)
        self.assertTrue(audit["fairness_pass"])
        self.assertEqual(audit["max_variance"], 0.0)
        self.assertEqual(audit["probe_sets_passed"], audit["probe_sets_count"])

        ov = audit["calibration_overall"]
        self.assertEqual(audit["calibration_total_rows"], 22)
        self.assertEqual(ov["exact_match_pct"], 100.0)
        self.assertEqual(ov["within_one_pct"], 100.0)
        self.assertEqual(ov["mae"], 0.0)

        ch = audit["cohort_hidden_talent"]
        self.assertEqual(len(ch["points"]), 120)
        self.assertEqual(len(ch["spotlights"]), 3)


class TestCredentials(unittest.TestCase):
    def test_blind_allow_list_and_tamper_detection(self) -> None:
        cred = issue_credential(
            learner_id="L001",
            target_role_id="J04",
            target_role_title="QA Tester",
            proven_skills=[{"skill_id": "S09", "skill": "Software testing", "level": 2, "level_label": "Working", "evidence_source": "adaptive_quiz"}],
            open_answer_level=3,
            assessment_language="kn",
            preferred_language="Marathi",
        )
        raw = json.dumps(cred, indent=2)
        self.assertEqual(cred["assessment_language"], "Kannada")
        for forbidden in ("college_tier", "college_name", "marks_percent", "gender", "home_language", "first_name"):
            self.assertNotIn(forbidden, cred)
        self.assertNotIn("Marathi", raw)

        self.assertEqual(verify_credential(raw)["status"], "VALID")
        tampered_payload = raw.replace('"level": 2', '"level": 3')
        self.assertEqual(verify_credential(tampered_payload)["status"], "TAMPERED")

        bad_sig_doc = dict(cred)
        bad_sig_doc["signature"] = ("0" if cred["signature"][0] != "0" else "1") + cred["signature"][1:]
        self.assertEqual(verify_credential(json.dumps(bad_sig_doc))["status"], "TAMPERED")
        self.assertEqual(verify_credential("{broken")["status"], "INVALID")

    def test_absent_assessment_language_is_not_assessed(self) -> None:
        cred = issue_credential("L001", "J04", "QA Tester", [], preferred_language="Marathi")
        self.assertEqual(cred["assessment_language"], "Not Assessed")


class TestAdaptiveAndRoadmap(unittest.TestCase):
    # Adaptive sessions are persisted in the database, so use an isolated temp SQLite DB
    # (ignored when DATABASE_URL points the suite at PostgreSQL).
    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        self._orig_db_path = db.DB_PATH
        db.DB_PATH = Path(self._tmpdir.name) / "test_skillproof.db"
        db.init_db()

    def tearDown(self) -> None:
        db.DB_PATH = self._orig_db_path
        self._tmpdir.cleanup()

    def test_adaptive_fast_answer_flagged(self) -> None:
        ds = load_datasets()
        ses = start_adaptive_session("L001", language="en", total_questions=4)
        cur = ses["item"]
        for i in range(4):
            ans = str(ds["items_map"][cur["item_id"]]["answer_key"]) if i % 2 == 0 else "WRONG"
            res = submit_adaptive_answer(ses["session_id"], cur["item_id"], ans, 1.2 if i == 0 else 15.0)
            cur = res["next_item"]
        self.assertTrue(res["completed"])
        self.assertEqual(res["anti_cheat"]["status"], "FLAGGED")
        codes = [s["code"] for s in res["anti_cheat"]["signals"]]
        self.assertIn("IMPOSSIBLY_FAST", codes)

    def test_roadmap_toposort_capacity_and_fallbacks(self) -> None:
        for lid, rid in [("L001", "J08"), ("L001", "J02"), ("L019", "J07"), ("L002", "J01")]:
            rm = build_roadmap(lid, rid, low_data=True)
            order = [g["skill_id"] for g in rm["gaps"]]
            for g in rm["gaps"]:
                for p in g["prerequisites"]:
                    self.assertLess(order.index(p), order.index(g["skill_id"]))
            for w in rm["weeks"]:
                self.assertLessEqual(w["total_minutes"], w["capacity_minutes"])
            if lid == "L001":
                self.assertIsNotNone(rm["language_fallback_note"])

    def test_recruiter_blind_strips_proxies(self) -> None:
        for qid in ("Q1", "Q2", "Q3", "Q4", "Q5", "Q6"):
            out = discover_learners(query_id=qid, blind=True)
            for c in out["candidates"]:
                for banned in ("college_tier", "marks_percent", "gender", "first_name"):
                    self.assertNotIn(banned, c)


class TestPortalEndToEndIsolatedDB(unittest.TestCase):
    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        self._orig_db_path = db.DB_PATH
        db.DB_PATH = Path(self._tmpdir.name) / "test_skillproof.db"
        db.init_db()

    def tearDown(self) -> None:
        db.DB_PATH = self._orig_db_path
        self._tmpdir.cleanup()

    def test_full_student_employer_rbac_journey(self) -> None:
        # 1. Register student
        sreg = portal_routes.register_student(
            portal_routes.StudentRegisterRequest(
                full_name="Test Learner",
                email="learner@test.edu",
                password="Password@123",
                college_name="Govt College",
                degree_branch="B.E. CSE",
                year_of_study="Final Year",
                preferred_language="Kannada",
                connectivity="patchy",
                target_role="J01",
            )
        )
        stu_lid = sreg["user"]["learner_id"]
        stu_user = {"user_id": sreg["user"]["user_id"], "role": "student", "email": "learner@test.edu", "full_name": "Test Learner", "learner_id": stu_lid, "token": sreg["token"]}

        # 2. Cross-role login rejected
        with self.assertRaises(HTTPException) as ctx:
            portal_routes.login(portal_routes.LoginRequest(email="learner@test.edu", password="Password@123", expected_role="employer"))
        self.assertEqual(ctx.exception.status_code, 403)

        # 3. Profile update + Kannada open assessment persisted
        portal_routes.update_student_profile(
            portal_routes.StudentProfileUpdateRequest(
                projects=[{"title": "Shop Billing App", "description": "Python CLI", "url": ""}],
                self_reported_skills=[{"skill_id": "S01", "self_level": 3, "evidence_text": "Built billing app"}],
            ),
            user=stu_user,
        )
        kn_ans = "ಇಂಡೆಕ್ಸ್ ಎಂದರೆ ಪುಸ್ತಕದ ಹಿಂದಿನ ಪಟ್ಟಿ ಇದ್ದಂತೆ. ಅದರಿಂದ ನಮಗೆ ಬೇಕಾದ ಪುಟ ನೇರವಾಗಿ ಸಿಗುತ್ತದೆ. ಡೇಟಾಬೇಸ್‌ನಲ್ಲಿ ಹುಡುಕಾಟ ವೇಗವಾಗುತ್ತದೆ, ಆದರೆ ಸ್ವಲ್ಪ ಹೆಚ್ಚು ಜಾಗ ಬೇಕಾಗುತ್ತದೆ."
        op = main.assess_open(main.OpenAssessRequest(learner_id=stu_lid, prompt_id="P1", answer_text=kn_ans, language="kn"), user=stu_user)
        self.assertEqual(op["score_0_to_4"], 3)

        # 4. Employer login & RBAC block on editing student assessment
        elog = portal_routes.login(portal_routes.LoginRequest(email="recruiter@cyberspade.demo", password="Employer@123", expected_role="employer"))
        emp_user = {"user_id": elog["user"]["user_id"], "role": "employer", "email": "recruiter@cyberspade.demo", "full_name": elog["user"]["full_name"], "learner_id": None, "token": elog["token"]}
        with self.assertRaises(HTTPException) as ctx:
            main.assess_open(main.OpenAssessRequest(learner_id=stu_lid, prompt_id="P1", answer_text=kn_ans, language="kn"), user=emp_user)
        self.assertEqual(ctx.exception.status_code, 403)

        # 5. Create opportunity, student applies (duplicate -> 409)
        opp = portal_routes.employer_create_opportunity(
            portal_routes.CreateOpportunityRequest(
                title="Graduate Engineer",
                description="Skill-first role",
                required_skills=[{"skill_id": "S05", "min_level": 2}],
            ),
            user=emp_user,
        )
        app_res = portal_routes.student_apply(portal_routes.ApplyRequest(opportunity_id=opp["opportunity_id"]), user=stu_user)
        with self.assertRaises(HTTPException) as ctx:
            portal_routes.student_apply(portal_routes.ApplyRequest(opportunity_id=opp["opportunity_id"]), user=stu_user)
        self.assertEqual(ctx.exception.status_code, 409)

        # 6. Blind discover strips college & marks
        disc = portal_routes.employer_discover_students(search=stu_lid, skills="", min_level=0, has_projects=False, language="all", blind=True, limit=10, user=emp_user)
        self.assertEqual(len(disc["students"]), 1)
        self.assertNotIn("college_name", disc["students"][0])
        self.assertNotIn("marks_percent", disc["students"][0])

        # 7. Shortlist (dup -> 409), update status & feedback -> student sees sync
        portal_routes.employer_add_shortlist(portal_routes.ShortlistRequest(learner_id=stu_lid, opportunity_id=opp["opportunity_id"]), user=emp_user)
        with self.assertRaises(HTTPException) as ctx:
            portal_routes.employer_add_shortlist(portal_routes.ShortlistRequest(learner_id=stu_lid, opportunity_id=opp["opportunity_id"]), user=emp_user)
        self.assertEqual(ctx.exception.status_code, 409)

        portal_routes.employer_update_application_status(
            app_res["application_id"],
            portal_routes.ApplicationStatusUpdateRequest(status="Interview stage", feedback_message="Strong reasoning!", rating=5),
            user=emp_user,
        )
        sapps = portal_routes.student_applications(user=stu_user)["applications"]
        self.assertEqual(sapps[0]["status"], "Interview stage")
        sfb = portal_routes.student_feedback(user=stu_user)["feedback"]
        self.assertEqual(sfb[0]["message"], "Strong reasoning!")


if __name__ == "__main__":
    unittest.main()
