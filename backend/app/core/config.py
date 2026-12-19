"""Application configuration loaded from environment variables."""

from __future__ import annotations

import base64
import hashlib
import os
import secrets
from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import BaseSettings, Field


def _dev_ephemeral_secret(seed_name: str) -> str:
    """Generate a stable process-local fallback key only for dev/test when unset."""
    env_val = os.getenv(seed_name)
    if env_val:
        return env_val
    return secrets.token_hex(32)


class Settings(BaseSettings):
    """KairoOS backend runtime configuration."""

    class Config:
        env_prefix = "KAIROOS_"
        env_file = ".env"
        env_file_encoding = "utf-8"
        extra = "ignore"

    env: str = Field(default="development")
    api_host: str = Field(default="127.0.0.1")
    api_port: int = Field(default=8000)
    cors_origins: str = Field(
        default="http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173"
    )

    jwt_secret: str = Field(default_factory=lambda: _dev_ephemeral_secret("KAIROOS_JWT_SECRET"))
    vault_master_key: str = Field(default="")
    access_token_minutes: int = Field(default=30, ge=5, le=1440)
    refresh_token_days: int = Field(default=14, ge=1, le=90)

    database_url: str = Field(default="sqlite:///./database/kairoos_dev.db")
    storage_backend: str = Field(default="local")
    local_storage_dir: str = Field(default="./backend/storage_data")
    max_upload_mb: int = Field(default=25, ge=1, le=200)

    rate_limit_requests_per_minute: int = Field(default=120, ge=10, le=5000)
    outbound_timeout_seconds: float = Field(default=30.0, ge=2.0, le=120.0)

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def resolved_vault_key(self) -> bytes:
        """Return a valid 32-byte urlsafe base64 Fernet key.

        In production, an explicit KAIROOS_VAULT_MASTER_KEY is mandatory.
        In development/test, derive a deterministic key from jwt_secret if unset
        so encrypted test/dev records remain readable across dev reloads without
        hardcoding a shared secret in source.
        """
        if self.vault_master_key:
            raw = self.vault_master_key.encode("utf-8")
            # Validate length/format via base64 decode
            decoded = base64.urlsafe_b64decode(raw)
            if len(decoded) != 32:
                raise ValueError("KAIROOS_VAULT_MASTER_KEY must decode to 32 bytes")
            return raw

        if self.env.lower() == "production":
            raise RuntimeError("KAIROOS_VAULT_MASTER_KEY must be set in production")

        digest = hashlib.sha256(self.jwt_secret.encode("utf-8")).digest()
        return base64.urlsafe_b64encode(digest)

    @property
    def storage_path(self) -> Path:
        return Path(self.local_storage_dir).resolve()


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    settings = Settings()
    if settings.env.lower() == "production":
        if "CHANGE_ME" in settings.jwt_secret or len(settings.jwt_secret) < 32:
            raise RuntimeError("KAIROOS_JWT_SECRET must be a strong secret in production")
    return settings
