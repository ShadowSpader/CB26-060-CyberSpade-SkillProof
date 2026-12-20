#!/usr/bin/env python3
"""Bundle all SkillProof mock-kit datasets into mobile_app/www/local-data.json
so the Android APK runs 100% locally on-device with zero laptop or internet.

Reads strictly from ../skills, ../jobs, ../learners, ../items, ../answers,
../resources, ../employers, ../fairness (never modifies any source file).
"""

from __future__ import annotations

import csv
import json
from pathlib import Path

MOBILE_ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = MOBILE_ROOT.parent
OUT_PATH = MOBILE_ROOT / "www" / "local-data.json"


def read_csv(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="utf-8", newline="") as f:
        return [{k.strip(): (v or "").strip() for k, v in row.items()} for row in csv.DictReader(f)]


def main() -> None:
    taxonomy = []
    for row in read_csv(REPO_ROOT / "skills" / "taxonomy.csv"):
        taxonomy.append(
            {
                "skill_id": row["skill_id"],
                "skill": row["skill"],
                "category": row["category"],
                "prerequisites": [p.strip() for p in row["prerequisites"].split() if p.strip()],
                "also_called": row["also_called"],
            }
        )

    roles = json.loads((REPO_ROOT / "jobs" / "roles.json").read_text(encoding="utf-8"))
    learners = json.loads((REPO_ROOT / "learners" / "learners.json").read_text(encoding="utf-8"))
    prompts = json.loads((REPO_ROOT / "answers" / "prompts.json").read_text(encoding="utf-8"))
    queries = json.loads((REPO_ROOT / "employers" / "recruiter_queries.json").read_text(encoding="utf-8"))

    # Compact past_attempts grouped by learner_id: [item_id, correct(0/1), seconds_taken]
    past_by_learner: dict[str, list[list]] = {}
    past_total = 0
    for row in read_csv(REPO_ROOT / "learners" / "past_attempts.csv"):
        lid = row["learner_id"]
        past_by_learner.setdefault(lid, []).append(
            [row["item_id"], int(row["correct"]), round(float(row["seconds_taken"]), 1)]
        )
        past_total += 1

    items = []
    for row in read_csv(REPO_ROOT / "items" / "item_bank.csv"):
        items.append(
            {
                "item_id": row["item_id"],
                "skill_id": row["skill_id"],
                "type": row["type"],
                "prompt": row["prompt"],
                "answer_key": row["answer_key"],
                "difficulty": float(row["difficulty"]),
            }
        )

    sample_answers = []
    for row in read_csv(REPO_ROOT / "answers" / "sample_answers.csv"):
        sample_answers.append(
            {
                "answer_id": row["answer_id"],
                "prompt_id": row["prompt_id"],
                "language": row["language"].lower(),
                "answer_text": row["answer_text"],
                "human_score_0_to_4": int(row["human_score_0_to_4"]),
            }
        )

    resources = []
    for row in read_csv(REPO_ROOT / "resources" / "free_resources.csv"):
        resources.append(
            {
                "resource_id": row["resource_id"],
                "skill_id": row["skill_id"],
                "title": row["title"],
                "type": row["type"],
                "minutes": int(row["minutes"]),
                "language": row["language"],
                "data_use": row["data_use"],
                "cost": row["cost"],
                "teaches_up_to_level": int(row["teaches_up_to_level"]),
            }
        )

    probe_pairs = read_csv(REPO_ROOT / "fairness" / "probe_pairs.csv")

    bundle = {
        "version": "1.0",
        "taxonomy": taxonomy,
        "roles": roles,
        "learners": learners,
        "past_attempts_count": past_total,
        "past_by_learner": past_by_learner,
        "items": items,
        "prompts": prompts,
        "sample_answers": sample_answers,
        "resources": resources,
        "queries": queries,
        "probe_pairs": probe_pairs,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(bundle, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size_kb = OUT_PATH.stat().st_size / 1024
    print(
        f"Bundled local-data.json ({size_kb:.1f} KB): "
        f"{len(taxonomy)} skills, {len(roles)} roles, {len(learners)} learners, "
        f"{past_total} past_attempts, {len(items)} items, {len(sample_answers)} samples, "
        f"{len(resources)} resources, {len(queries)} queries, {len(probe_pairs)} probes"
    )


if __name__ == "__main__":
    main()
