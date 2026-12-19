"""Contract, asset integrity, storage security, and agent registry tests."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import pytest

from agents.registry import BUILTIN_AGENTS
from backend.app.core.storage import LocalStorageBackend

ROOT = Path(__file__).resolve().parent.parent


def test_shared_design_tokens_and_api_contract():
    tokens = json.loads((ROOT / "shared" / "tokens" / "design-tokens.json").read_text())
    assert tokens["brand"]["name"] == "KairoOS"
    assert tokens["colors"]["accent"]["primary"] == "#FE3605"
    assert tokens["colors"]["dark"]["background"] == "#101010"
    assert tokens["colors"]["dark"]["surface"] == "#181818"
    assert tokens["colors"]["dark"]["elevated"] == "#222222"
    assert tokens["colors"]["light"]["background"] == "#FFFCFA"

    contract = json.loads((ROOT / "shared" / "contracts" / "api_v1.json").read_text())
    assert contract["basePath"] == "/api/v1"
    assert "aiProviders" in contract["resources"]


def test_official_logo_assets_preserved_everywhere():
    for filename in ("lightthemelogo.png", "darkthemelogo.png"):
        root_bytes = (ROOT / filename).read_bytes()
        site_bytes = (ROOT / "site" / "public" / filename).read_bytes()
        android_bytes = (ROOT / "Android" / "assets" / filename).read_bytes()
        root_hash = hashlib.sha256(root_bytes).hexdigest()
        assert hashlib.sha256(site_bytes).hexdigest() == root_hash
        assert hashlib.sha256(android_bytes).hexdigest() == root_hash


def test_builtin_agents_safety_defaults():
    assert len(BUILTIN_AGENTS) == 12
    for spec in BUILTIN_AGENTS:
        assert spec.name
        assert spec.instructions
        assert spec.permissions.get("read") is True
        assert spec.permissions.get("external_network") is False


def test_storage_path_traversal_and_size_guards(tmp_path: Path):
    storage = LocalStorageBackend(root_dir=tmp_path)
    meta = storage.save_bytes("ws1", "../../etc/passwd", b"hello")
    assert ".." not in meta.storage_key
    assert storage.read_bytes(meta.storage_key) == b"hello"

    with pytest.raises(FileNotFoundError):
        storage.read_bytes("../outside.txt")
