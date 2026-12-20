"""Authentication & Role-Based Access Control (RBAC) for SkillProof.

Uses Python stdlib cryptographic primitives (zero external dependencies):
- Password hashing: hashlib.scrypt (N=16384, r=8, p=1, random 16-byte salt)
- Constant-time checks: hmac.compare_digest
- Opaque server-side sessions: 32-byte secrets token, stored hashed (SHA-256) in SQLite
- Strict role guards: require_student & require_employer
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import Depends, Header, HTTPException

from db import get_conn, hash_password_raw, utc_now


def hash_password(password: str) -> str:
    return hash_password_raw(password)


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, salt_hex, derived_hex = stored_hash.split("$", 2)
        if scheme != "scrypt":
            return False
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(derived_hex)
        actual = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1, dklen=len(expected))
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def _token_digest(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_session(user_id: str, role: str, ttl_days: int = 7) -> str:
    raw_token = secrets.token_urlsafe(32)
    now_dt = datetime.now(timezone.utc).replace(microsecond=0)
    exp_dt = now_dt + timedelta(days=ttl_days)
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO auth_sessions (token_hash, user_id, role, created_at, expires_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (_token_digest(raw_token), user_id, role, now_dt.isoformat(), exp_dt.isoformat()),
        )
    return raw_token


def revoke_session(token: str) -> None:
    if not token:
        return
    with get_conn() as conn:
        conn.execute("DELETE FROM auth_sessions WHERE token_hash = ?", (_token_digest(token),))


def _lookup_token(raw_token: str | None) -> dict[str, Any] | None:
    if not raw_token:
        return None
    digest = _token_digest(raw_token)
    now_iso = utc_now()
    with get_conn() as conn:
        row = conn.execute(
            """
            SELECT u.user_id, u.role, u.email, u.full_name, s.expires_at,
                   sp.learner_id
            FROM auth_sessions s
            JOIN users u ON u.user_id = s.user_id
            LEFT JOIN student_profiles sp ON sp.user_id = u.user_id
            WHERE s.token_hash = ?
            """,
            (digest,),
        ).fetchone()
        if not row:
            return None
        if row["expires_at"] < now_iso:
            conn.execute("DELETE FROM auth_sessions WHERE token_hash = ?", (digest,))
            return None
        return {
            "user_id": row["user_id"],
            "role": row["role"],
            "email": row["email"],
            "full_name": row["full_name"],
            "learner_id": row["learner_id"],
            "token": raw_token,
        }


def _extract_bearer(authorization: str | None) -> str | None:
    if not authorization:
        return None
    parts = authorization.strip().split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return None


def get_optional_user(authorization: str | None = Header(default=None)) -> dict[str, Any] | None:
    token = _extract_bearer(authorization)
    return _lookup_token(token)


def get_current_user(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    token = _extract_bearer(authorization)
    user = _lookup_token(token)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required. Please log in.")
    return user


def require_student(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    if user["role"] != "student":
        raise HTTPException(status_code=403, detail="Access denied: Student account required.")
    return user


def require_employer(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    if user["role"] != "employer":
        raise HTTPException(status_code=403, detail="Access denied: Employer/Recruiter account required.")
    return user


def create_password_reset_code(email: str) -> dict[str, Any] | None:
    email_norm = email.strip().lower()
    now_dt = datetime.now(timezone.utc).replace(microsecond=0)
    exp_dt = now_dt + timedelta(minutes=20)
    code = f"{secrets.randbelow(900000) + 100000}"
    code_hash = hashlib.sha256(code.encode("utf-8")).hexdigest()
    reset_id = f"RST-{secrets.token_hex(4).upper()}"
    with get_conn() as conn:
        user = conn.execute("SELECT user_id, role FROM users WHERE email = ?", (email_norm,)).fetchone()
        if not user:
            return None
        conn.execute(
            """
            INSERT INTO password_resets (reset_id, user_id, code_hash, expires_at, used, created_at)
            VALUES (?, ?, ?, ?, 0, ?)
            """,
            (reset_id, user["user_id"], code_hash, exp_dt.isoformat(), now_dt.isoformat()),
        )
    return {
        "reset_id": reset_id,
        "demo_reset_code": code,
        "expires_at": exp_dt.isoformat(),
    }


def consume_password_reset(email: str, code: str, new_password: str) -> bool:
    email_norm = email.strip().lower()
    code_hash = hashlib.sha256(code.strip().encode("utf-8")).hexdigest()
    now_iso = utc_now()
    with get_conn() as conn:
        user = conn.execute("SELECT user_id FROM users WHERE email = ?", (email_norm,)).fetchone()
        if not user:
            return False
        rst = conn.execute(
            """
            SELECT reset_id, expires_at FROM password_resets
            WHERE user_id = ? AND code_hash = ? AND used = 0
            ORDER BY created_at DESC LIMIT 1
            """,
            (user["user_id"], code_hash),
        ).fetchone()
        if not rst or rst["expires_at"] < now_iso:
            return False
        new_hash = hash_password(new_password)
        conn.execute(
            "UPDATE users SET password_hash = ?, updated_at = ? WHERE user_id = ?",
            (new_hash, now_iso, user["user_id"]),
        )
        conn.execute("UPDATE password_resets SET used = 1 WHERE reset_id = ?", (rst["reset_id"],))
        # Revoke existing sessions on password reset
        conn.execute("DELETE FROM auth_sessions WHERE user_id = ?", (user["user_id"],))
    return True
