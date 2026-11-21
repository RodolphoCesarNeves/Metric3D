"""Authentication helpers for the private Fox 3D Studio API."""
from __future__ import annotations

import hmac


def valid_bearer_token(authorization: str | None, expected: str | None) -> bool:
    expected_token = (expected or "").strip()
    supplied_header = (authorization or "").strip()
    if len(expected_token) < 32 or not supplied_header.lower().startswith("bearer "):
        return False
    supplied_token = supplied_header[7:].strip()
    return bool(supplied_token) and hmac.compare_digest(supplied_token, expected_token)
