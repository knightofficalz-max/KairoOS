"""Health and readiness endpoints."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from ...core.config import get_settings
from ...db.session import get_db

router = APIRouter(tags=["health"])


@router.get("/health")
def health_check(db: Session = Depends(get_db)) -> dict:
    db_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_ok = False

    settings = get_settings()
    storage_ok = True
    try:
        settings.storage_path.mkdir(parents=True, exist_ok=True)
    except Exception:
        storage_ok = False

    return {
        "status": "ok" if (db_ok and storage_ok) else "degraded",
        "service": "kairoos-api",
        "version": "1.0.0",
        "database": "ok" if db_ok else "error",
        "storage": "ok" if storage_ok else "error",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
