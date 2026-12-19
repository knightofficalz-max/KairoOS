"""Security primitives: bcrypt hashing, JWT tokens, Fernet secret vault, and SSRF validation."""

from __future__ import annotations

import hashlib
import ipaddress
import secrets
import socket
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional, Tuple
from urllib.parse import urlparse

import bcrypt
import jwt
from cryptography.fernet import Fernet, InvalidToken

from .config import get_settings


def hash_password(password: str) -> str:
    """Hash a plaintext password using bcrypt."""
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored bcrypt hash."""
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def hash_token(token: str) -> str:
    """Return SHA-256 hex digest of an opaque or refresh token for DB storage."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_access_token(
    user_id: str,
    workspace_id: str,
    session_id: str,
    expires_minutes: Optional[int] = None,
) -> str:
    """Create a signed JWT access token."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    exp = now + timedelta(minutes=expires_minutes or settings.access_token_minutes)
    payload = {
        "sub": user_id,
        "wid": workspace_id,
        "sid": session_id,
        "typ": "access",
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
        "jti": secrets.token_hex(12),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def create_refresh_token(user_id: str, session_id: str) -> Tuple[str, datetime]:
    """Create a signed JWT refresh token and return (token, expires_at)."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    exp = now + timedelta(days=settings.refresh_token_days)
    payload = {
        "sub": user_id,
        "sid": session_id,
        "typ": "refresh",
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
        "jti": secrets.token_hex(16),
    }
    token = jwt.encode(payload, settings.jwt_secret, algorithm="HS256")
    return token, exp


def decode_token(token: str, expected_type: str = "access") -> Dict[str, Any]:
    """Decode and validate a JWT token's signature, expiry, and type."""
    settings = get_settings()
    payload = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    if payload.get("typ") != expected_type:
        raise jwt.InvalidTokenError(f"Expected token type {expected_type}")
    return payload


def encrypt_secret(plaintext: str) -> str:
    """Encrypt an API key or credential with the backend Fernet vault key."""
    key = get_settings().resolved_vault_key
    return Fernet(key).encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str) -> str:
    """Decrypt a stored credential inside backend memory only."""
    key = get_settings().resolved_vault_key
    try:
        return Fernet(key).decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise ValueError("Stored credential could not be decrypted") from exc


def mask_secret(secret: str) -> str:
    """Return a non-reversible masked representation for UI display."""
    cleaned = secret.strip()
    if len(cleaned) <= 6:
        return "••••••"
    return f"{cleaned[:3]}••••{cleaned[-4:]}"


_NAT64_PREFIX = ipaddress.IPv6Network("64:ff9b::/96")


def _is_disallowed_ip(ip_obj: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if isinstance(ip_obj, ipaddress.IPv6Address):
        if ip_obj.ipv4_mapped is not None:
            return _is_disallowed_ip(ip_obj.ipv4_mapped)
        if ip_obj in _NAT64_PREFIX:
            embedded_v4 = ipaddress.IPv4Address(int(ip_obj) & 0xFFFFFFFF)
            return _is_disallowed_ip(embedded_v4)

    return (
        ip_obj.is_private
        or ip_obj.is_loopback
        or ip_obj.is_link_local
        or ip_obj.is_multicast
        or ip_obj.is_reserved
        or ip_obj.is_unspecified
    )


def validate_outbound_url(raw_url: str, allow_http_in_dev: bool = False) -> str:
    """Validate an external URL against SSRF, unsafe schemes, and private networks.

    Raises ValueError if the URL is invalid or resolves to a restricted address.
    """
    parsed = urlparse(raw_url.strip())
    allowed_schemes = {"https"}
    if allow_http_in_dev and get_settings().env.lower() in {"development", "test"}:
        allowed_schemes.add("http")

    if parsed.scheme.lower() not in allowed_schemes:
        raise ValueError(f"Unsupported URL scheme '{parsed.scheme}'; HTTPS is required")

    if not parsed.netloc or not parsed.hostname:
        raise ValueError("URL must include a valid hostname")

    if parsed.username or parsed.password:
        raise ValueError("URL credentials in authority are not allowed")

    hostname = parsed.hostname.lower()
    if hostname in {"localhost", "127.0.0.1", "::1", "0.0.0.0"} or hostname.endswith(".local"):
        raise ValueError("Localhost and local network hostnames are blocked")

    # Direct IP literal check
    try:
        ip_literal = ipaddress.ip_address(hostname)
    except ValueError:
        ip_literal = None

    if ip_literal is not None:
        if _is_disallowed_ip(ip_literal):
            raise ValueError("Private, loopback, and link-local IP addresses are blocked")
        return raw_url.strip()

    # Resolve DNS when possible to prevent private-IP DNS rebinding; if offline, still enforce literal checks
    try:
        infos = socket.getaddrinfo(hostname, parsed.port or (443 if parsed.scheme == "https" else 80))
        for info in infos:
            addr = info[4][0].split("%")[0]
            ip_obj = ipaddress.ip_address(addr)
            if _is_disallowed_ip(ip_obj):
                raise ValueError("Target hostname resolves to a restricted network address")
    except socket.gaierror:
        # DNS may not resolve in isolated test environments; allow non-local domain format
        pass

    return raw_url.strip()
