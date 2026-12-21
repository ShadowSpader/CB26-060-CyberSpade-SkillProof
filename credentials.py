"""Tamper-resistant HMAC-SHA256 SkillProof Credential Issuer & Verifier.

Strictly omits college name, college_tier, marks_percent, gender, and
home_language so employers evaluate proven ability without credential bias.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import uuid
from datetime import datetime, timezone
from typing import Any

from runtime import MIN_SECRET_LENGTH, is_production

# Production REQUIRES SKILLPROOF_SECRET (no fallback). Outside production a deterministic local demo
# key is used so downloaded credentials stay verifiable across uvicorn --reload cycles.
_DEMO_FALLBACK_KEY = "skillproof-demo-local-hmac-key-cb26-060"
_BLIND_OMITTED_FIELDS = [
    "college_name",
    "college_tier",
    "marks_percent",
    "gender",
    "home_language",
    "first_name",
]


class SigningSecretError(RuntimeError):
    """Raised in production when SKILLPROOF_SECRET is missing or too weak."""


def signing_secret_status() -> dict[str, Any]:
    """Safe-to-expose status (never includes the secret itself)."""
    env_key = os.environ.get("SKILLPROOF_SECRET", "").strip()
    if env_key:
        if is_production() and len(env_key) < MIN_SECRET_LENGTH:
            return {"configured": False, "mode": "too_short", "ok": False}
        return {"configured": True, "mode": "env:SKILLPROOF_SECRET", "ok": True}
    return {"configured": False, "mode": "local_demo_key", "ok": not is_production()}


def _get_signing_secret() -> tuple[bytes, str]:
    env_key = os.environ.get("SKILLPROOF_SECRET", "").strip()
    if env_key:
        if is_production() and len(env_key) < MIN_SECRET_LENGTH:
            raise SigningSecretError(
                f"SKILLPROOF_SECRET must be at least {MIN_SECRET_LENGTH} characters in production."
            )
        return env_key.encode("utf-8"), "env:SKILLPROOF_SECRET"
    if is_production():
        raise SigningSecretError(
            "SKILLPROOF_SECRET is not set. Credential signing is disabled in production without it "
            "(generate one with: python -c \"import secrets; print(secrets.token_urlsafe(48))\")."
        )
    return _DEMO_FALLBACK_KEY.encode("utf-8"), "local_demo_key"


def _canonical_json(obj: dict[str, Any]) -> bytes:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def _compute_signature(payload: dict[str, Any]) -> tuple[str, str]:
    secret, mode = _get_signing_secret()
    digest = hmac.new(secret, _canonical_json(payload), hashlib.sha256).hexdigest()
    return digest, mode


_ALLOWED_ASSESSMENT_LANGUAGES: dict[str, str] = {
    "en": "English",
    "english": "English",
    "hi": "Hindi",
    "hindi": "Hindi",
    "kn": "Kannada",
    "kannada": "Kannada",
}


def _normalize_assessment_language(raw_lang: str | None) -> str:
    """Only allow English, Hindi, or Kannada actually used in Part B; else Not Assessed."""
    key = str(raw_lang or "").strip().lower()
    return _ALLOWED_ASSESSMENT_LANGUAGES.get(key, "Not Assessed")


def issue_credential(
    learner_id: str,
    target_role_id: str,
    target_role_title: str,
    proven_skills: list[dict[str, Any]],
    open_answer_level: int | None = None,
    anti_cheat_status: str = "VERIFIED",
    assessment_language: str | None = None,
    preferred_language: str | None = None,  # Deprecated kwarg: ignored so home_language never leaks.
) -> dict[str, Any]:
    """Issue a blinded HMAC-SHA256 signed JSON credential."""
    # Construct strict allow-list payload - demographic/college/marks/home_language are NEVER included.
    _ = preferred_language
    clean_skills = [
        {
            "skill_id": str(s["skill_id"]),
            "skill": str(s["skill"]),
            "level": int(s["level"]),
            "level_label": str(s["level_label"]),
            "evidence_source": str(s.get("evidence_source", "observed")),
        }
        for s in sorted(proven_skills, key=lambda x: (-int(x["level"]), str(x["skill_id"])))
        if int(s["level"]) > 0
    ]

    issued_at = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    cred_id = f"SP-{learner_id}-{uuid.uuid4().hex[:8].upper()}"

    payload: dict[str, Any] = {
        "schema_version": "1.0",
        "credential_id": cred_id,
        "issuer": "SkillProof (CodeBharat 2026 · Team CyberSpade CB26-060)",
        "issued_at": issued_at,
        "candidate_handle": f"SP-CAND-{learner_id}",
        "learner_id": learner_id,
        "target_role_id": target_role_id,
        "target_role_title": target_role_title,
        "assessment_language": _normalize_assessment_language(assessment_language),
        "open_answer_level": open_answer_level,
        "anti_cheat_status": anti_cheat_status,
        "blind_fields_omitted": list(_BLIND_OMITTED_FIELDS),
        "proven_skills": clean_skills,
    }

    signature, signing_mode = _compute_signature(payload)
    signed_document = {
        **payload,
        "signature_algorithm": "HMAC-SHA256",
        "signing_mode": signing_mode,
        "signature": signature,
    }
    return signed_document


def verify_credential(json_text: str) -> dict[str, Any]:
    """Verify a signed SkillProof JSON credential.

    Even a 1-character change in any field or signature returns TAMPERED.
    Malformed JSON or missing required fields returns INVALID.
    """
    verified_at = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    raw = str(json_text or "").strip()
    if not raw:
        return {
            "status": "INVALID",
            "message": "Empty credential input.",
            "tampered_reason": "Paste or issue a JSON credential to verify.",
            "verified_at": verified_at,
            "payload_summary": None,
        }

    try:
        doc = json.loads(raw)
    except json.JSONDecodeError as exc:
        return {
            "status": "INVALID",
            "message": "Invalid JSON syntax - cannot parse credential.",
            "tampered_reason": f"JSON error at line {exc.lineno}, column {exc.colno}: {exc.msg}",
            "verified_at": verified_at,
            "payload_summary": None,
        }

    if not isinstance(doc, dict):
        return {
            "status": "INVALID",
            "message": "Credential must be a JSON object.",
            "tampered_reason": "Root JSON value is not an object.",
            "verified_at": verified_at,
            "payload_summary": None,
        }

    provided_sig = doc.get("signature")
    algo = doc.get("signature_algorithm")
    if not provided_sig or not isinstance(provided_sig, str):
        return {
            "status": "INVALID",
            "message": "Missing HMAC-SHA256 signature field.",
            "tampered_reason": "Required 'signature' field is absent or malformed.",
            "verified_at": verified_at,
            "payload_summary": None,
        }
    if algo != "HMAC-SHA256":
        return {
            "status": "TAMPERED",
            "message": "Signature algorithm mismatch detected.",
            "tampered_reason": f"Expected HMAC-SHA256, found '{algo}'.",
            "verified_at": verified_at,
            "payload_summary": None,
        }

    # Check strictly that no forbidden biased field was injected into the document.
    payload = {
        k: v for k, v in doc.items()
        if k not in ("signature", "signature_algorithm", "signing_mode")
    }
    expected_sig, _ = _compute_signature(payload)

    if not hmac.compare_digest(provided_sig.strip().lower(), expected_sig.lower()):
        return {
            "status": "TAMPERED",
            "message": "TAMPERED: Cryptographic signature mismatch!",
            "tampered_reason": (
                "Recomputed HMAC-SHA256 digest does not match the attached signature. "
                "At least 1 character in the payload or signature was altered."
            ),
            "verified_at": verified_at,
            "payload_summary": {
                "credential_id": doc.get("credential_id"),
                "candidate_handle": doc.get("candidate_handle"),
                "expected_prefix": expected_sig[:12] + "...",
                "received_prefix": provided_sig[:12] + "...",
            },
        }

    injected_biased = [f for f in ("college_tier", "college_name", "marks_percent", "gender", "home_language") if f in payload]
    if injected_biased:
        return {
            "status": "TAMPERED",
            "message": "Policy violation: blinded credential contains forbidden demographic field(s).",
            "tampered_reason": f"Found: {', '.join(injected_biased)}",
            "verified_at": verified_at,
            "payload_summary": None,
        }

    return {
        "status": "VALID",
        "message": "VALID: Authentic, untampered SkillProof credential.",
        "tampered_reason": None,
        "verified_at": verified_at,
        "payload_summary": {
            "credential_id": payload.get("credential_id"),
            "candidate_handle": payload.get("candidate_handle"),
            "target_role_title": payload.get("target_role_title"),
            "issued_at": payload.get("issued_at"),
            "skill_count": len(payload.get("proven_skills", [])),
            "anti_cheat_status": payload.get("anti_cheat_status"),
            "blind_fields_omitted": payload.get("blind_fields_omitted", []),
            "signature_prefix": expected_sig[:16] + "...",
        },
    }
