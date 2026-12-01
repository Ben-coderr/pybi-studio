"""Workspace status, session reset, and settings persistence routes."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Body

from backend.state import session

router = APIRouter(prefix="/api", tags=["system"])


@router.get("/health")
def health_check() -> dict[str, Any]:
    return {
        "status": "ok",
        "version": "3.0.0",
        "architecture": "FastAPI + Core Engines + React 18",
    }


@router.get("/status")
def get_status() -> dict[str, Any]:
    df = session.active_df
    has_data = df is not None
    rows = len(df) if df is not None else 0
    cols = df.shape[1] if df is not None else 0
    return {
        "has_data": has_data,
        "dataset_name": session.dataset_name,
        "rows": rows,
        "cols": cols,
        "use_cleaned": session.use_cleaned,
        "recipe_steps": len(session.recipe.steps),
        "kpis_count": len(session.kpis),
        "charts_count": len(session.charts),
        "ml_trained": session.ml_result is not None,
    }


@router.post("/reset")
def reset_session() -> dict[str, bool]:
    session.reset_all()
    return {"success": True}


@router.get("/settings")
def get_settings() -> dict[str, Any]:
    return session.load_settings()


@router.post("/settings")
def save_settings(payload: dict[str, Any] = Body(...)) -> dict[str, Any]:
    saved = session.save_settings(payload)
    return {"success": True, "settings": saved}
