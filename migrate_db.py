#!/usr/bin/env python3
"""Create / upgrade the SkillProof schema (and seed the mock kit) on the configured database.

    DATABASE_URL=postgresql://... python migrate_db.py                 # create schema + idempotent seed
    DATABASE_URL=postgresql://... python migrate_db.py --from-sqlite skillproof.db
                                                                       # also copy rows from a local SQLite file

Safe to re-run: every statement is CREATE ... IF NOT EXISTS / INSERT ... ON CONFLICT DO NOTHING.
Never prints the connection string.
"""

from __future__ import annotations

import argparse
import sqlite3
import sys
from pathlib import Path

import db
from runtime import use_postgres

# Parents before children (foreign keys). assessment_sessions is transient and not copied.
COPY_ORDER = [
    "users", "auth_sessions", "password_resets", "student_profiles", "employer_profiles",
    "verified_skills", "assessment_records", "completed_milestones", "opportunities",
    "applications", "shortlists", "employer_feedback",
]


def copy_from_sqlite(path: Path) -> dict[str, int]:
    src = sqlite3.connect(str(path))
    src.row_factory = sqlite3.Row
    copied: dict[str, int] = {}
    try:
        with db.get_conn() as dst:
            for table in COPY_ORDER:
                try:
                    rows = src.execute(f"SELECT * FROM {table}").fetchall()
                except sqlite3.OperationalError:
                    continue  # table absent in an older file
                if not rows:
                    copied[table] = 0
                    continue
                cols = rows[0].keys()
                sql = f"INSERT OR IGNORE INTO {table} ({', '.join(cols)}) VALUES ({', '.join('?' for _ in cols)})"
                for r in rows:
                    dst.execute(sql, tuple(r[c] for c in cols))
                copied[table] = len(rows)
    finally:
        src.close()
    return copied


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--from-sqlite", type=Path, help="copy existing rows from this SQLite file")
    args = ap.parse_args()

    if not use_postgres():
        print("DATABASE_URL is not set; this would only touch the local SQLite file "
              f"({db.DB_PATH}). Set DATABASE_URL to migrate PostgreSQL.", file=sys.stderr)
    print(f"Backend: {db.db_backend()}")
    db.init_db()
    print("Schema ready and mock kit seeded (idempotent).")
    if args.from_sqlite:
        if not args.from_sqlite.is_file():
            print(f"SQLite file not found: {args.from_sqlite}", file=sys.stderr)
            return 2
        for table, n in copy_from_sqlite(args.from_sqlite).items():
            print(f"  copied {n:>5} rows -> {table}")
    with db.get_conn() as conn:
        for t in ("users", "student_profiles", "opportunities", "assessment_records", "assessment_sessions"):
            print(f"  {t}: {conn.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
