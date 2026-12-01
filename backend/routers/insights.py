"""Automated Statistical Insights API routes."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from backend.state import fig_to_dict, session
from core.charts import build_chart
from core.insights import discover_insights

router = APIRouter(prefix="/api/insights", tags=["insights"])


@router.get("")
def get_insights() -> list[dict[str, Any]]:
    df = session.active_df
    if df is None or len(df) < 5:
        return []

    if session._cached_insights and session._cached_insights[0] == session.cache_version:
        return session._cached_insights[1]

    insights = discover_insights(df, session.active_profiles)
    result = []
    for ins in insights:
        fig = build_chart(ins.chart_spec, df)
        result.append({
            "id": ins.id,
            "title": ins.title,
            "category": ins.category.value,
            "importance": ins.importance_score,
            "description": ins.description,
            "spec": ins.chart_spec.to_dict(),
            "plotly_json": fig_to_dict(fig),
        })
    session._cached_insights = (session.cache_version, result)
    return result
