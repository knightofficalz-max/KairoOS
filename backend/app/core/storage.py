"""Workspace-isolated object storage abstraction (local filesystem & S3 configuration guard)."""

from __future__ import annotations

import hashlib
import re
import uuid
from dataclasses import dataclass
from pathlib import Path

from .config import get_settings

_SAFE_FILENAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


@dataclass(frozen=True)
class StoredFileMeta:
    storage_key: str
    filename: str
    sha256: str
    size_bytes: int


def sanitize_filename(name: str) -> str:
    base = Path(name).name or "upload.bin"
    cleaned = _SAFE_FILENAME_RE.sub("_", base).strip("._")
    return cleaned[:120] or "upload.bin"


class LocalStorageBackend:
    """Path-traversal-safe local object storage isolated by workspace."""

    def __init__(self, root_dir: Path | None = None) -> None:
        settings = get_settings()
        self.root_dir = (root_dir or settings.storage_path).resolve()
        self.root_dir.mkdir(parents=True, exist_ok=True)
        self.max_bytes = settings.max_upload_mb * 1024 * 1024

    def save_bytes(self, workspace_id: str, filename: str, content: bytes) -> StoredFileMeta:
        if len(content) > self.max_bytes:
            raise ValueError(f"File exceeds maximum upload limit of {self.max_bytes // (1024 * 1024)} MB")

        safe_ws = re.sub(r"[^A-Za-z0-9_-]", "", workspace_id) or "default"
        safe_name = sanitize_filename(filename)
        unique_name = f"{uuid.uuid4().hex}_{safe_name}"
        rel_key = f"{safe_ws}/{unique_name}"

        target = (self.root_dir / rel_key).resolve()
        if not str(target).startswith(str(self.root_dir)):
            raise ValueError("Invalid storage path")

        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)

        digest = hashlib.sha256(content).hexdigest()
        return StoredFileMeta(
            storage_key=rel_key,
            filename=safe_name,
            sha256=digest,
            size_bytes=len(content),
        )

    def read_bytes(self, storage_key: str) -> bytes:
        target = (self.root_dir / storage_key).resolve()
        if not str(target).startswith(str(self.root_dir)) or not target.is_file():
            raise FileNotFoundError("Stored file not found")
        return target.read_bytes()

    def delete(self, storage_key: str) -> bool:
        target = (self.root_dir / storage_key).resolve()
        if not str(target).startswith(str(self.root_dir)) or not target.is_file():
            return False
        target.unlink()
        return True
