"""Pytest fixtures providing isolated temporary SQLite DB and storage for KairoOS tests."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))


@pytest.fixture()
def client(tmp_path: Path):
    db_file = tmp_path / "kairoos_test.db"
    storage_dir = tmp_path / "storage"

    os.environ["KAIROOS_ENV"] = "test"
    os.environ["KAIROOS_JWT_SECRET"] = "test_secret_key_for_kairoos_suite_0123456789abcdef"
    os.environ["KAIROOS_DATABASE_URL"] = f"sqlite:///{db_file}"
    os.environ["KAIROOS_LOCAL_STORAGE_DIR"] = str(storage_dir)

    from backend.app.core.config import get_settings
    from backend.app.db.session import init_db, reset_engine
    from backend.app.main import create_app

    get_settings.cache_clear()
    reset_engine(f"sqlite:///{db_file}")
    init_db()

    app = create_app()
    with TestClient(app) as tc:
        yield tc
