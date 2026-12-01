"""Data Quality & Health Score API routes."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException

from backend.state import session
from core.quality import assess_quality

router = APIRouter(prefix="/api/quality", tags=["quality"])


@router.get("")
def get_quality_report() -> dict[str, Any]:
    df_to_assess = session.active_df
    if df_to_assess is None:
        raise HTTPException(status_code=400, detail="No dataset loaded.")

    if session._cached_quality and session._cached_quality[0] == session.cache_version:
        report = session._cached_quality[1]
    else:
        profiles = session.active_profiles
        report = assess_quality(df_to_assess, profiles, session.type_failures)
        session._cached_quality = (session.cache_version, report)

    cols_missing = [
        {"column": cq.name, "count": cq.n_missing, "pct": cq.pct_missing}
        for cq in report.columns.values()
        if cq.n_missing > 0
    ]
    cols_missing.sort(key=lambda x: x["pct"], reverse=True)

    suggestions = [
        {
            "id": s.id,
            "column": s.column,
            "issue_type": s.issue_type,
            "title": s.title_text or s.title_key,
            "message": s.message_text or s.message_key,
            "title_key": s.title_key,
            "message_key": s.message_key,
            "kwargs": s.message_kwargs,
            "severity": s.severity,
            "action_type": s.action_type,
            "action_params": s.action_params,
        }
        for s in report.suggestions
    ]

    col_details = [
        {
            "name": cq.name,
            "sem_type": cq.sem_type.value if hasattr(cq.sem_type, "value") else str(cq.sem_type),
            "missing": cq.n_missing,
            "pct_missing": cq.pct_missing,
            "outliers": cq.n_outliers,
            "pct_outliers": cq.pct_outliers,
            "unique": cq.n_unique,
            "is_constant": cq.is_constant,
            "stats": {k: str(v) for k, v in cq.stats.items()},
        }
        for cq in report.columns.values()
    ]

    return {
        "health_score": report.health_score,
        "completeness_score": report.completeness_score,
        "uniqueness_score": report.uniqueness_score,
        "validity_score": report.validity_score,
        "consistency_score": report.consistency_score,
        "total_rows": report.n_rows,
        "total_cols": report.n_cols,
        "total_cells": report.total_cells,
        "total_missing": report.total_missing,
        "pct_missing": report.pct_missing,
        "duplicate_rows": report.n_duplicates,
        "pct_duplicates": report.pct_duplicates,
        "columns_with_missing": cols_missing,
        "suggestions": suggestions,
        "column_details": col_details,
    }
