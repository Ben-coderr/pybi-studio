"""Charts, 34-Chart Catalog, Smart Recommender, and NLQ API routes."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Body, HTTPException

from backend.schemas import NLQRequest, RecommendRequest
from backend.state import fig_to_dict, session
from core.chart_catalog import CHART_CATALOG
from core.charts import ChartSpec, build_chart_with_data
from core.filters import apply_filters
from core.nlq import query_to_chart
from core.profiler import SemType
from core.recommender import recommend_charts, suggest_dimension, suggest_measure

router = APIRouter(prefix="/api/charts", tags=["charts"])


@router.get("/catalog")
def get_chart_catalog() -> list[dict[str, Any]]:
    """Return metadata, guides, and importance notes for all chart types."""
    return CHART_CATALOG


@router.get("/defaults")
def get_chart_defaults() -> dict[str, Any]:
    """Sensible first chart for the active dataset (e.g. total revenue by region, not sum of prices)."""
    df = session.active_df
    if df is None:
        return {"x": None, "y": None, "aggregation": "count", "chart_type": "bar"}
    profs = session.active_profiles
    measure, agg = suggest_measure(df, profs)
    dim = suggest_dimension(df, profs)
    if dim is None:
        dim = next((p.name for p in profs if p.sem_type == SemType.DATETIME and p.name in df.columns), None)
    return {"x": dim, "y": measure, "aggregation": agg, "chart_type": "bar"}


@router.post("/recommend")
def get_chart_recommendations(req: RecommendRequest) -> list[dict[str, Any]]:
    df = session.active_df
    if df is None:
        return []
    recs = recommend_charts(req.columns, df, session.active_profiles)
    result = []
    for r in recs:
        fig, _ = build_chart_with_data(r.spec, df)
        result.append({
            "chart_type": r.chart_type,
            "title": r.title,
            "score": r.score,
            "reason": r.reason_text,
            "spec": r.spec.to_dict(),
            "plotly_json": fig_to_dict(fig),
        })
    return result


@router.post("/build")
def build_plotly_chart(spec: dict[str, Any] = Body(...)) -> dict[str, Any]:
    df = session.active_df
    if df is None:
        raise HTTPException(status_code=400, detail="No data loaded.")
    chart_spec = ChartSpec.from_dict(spec)
    filtered = apply_filters(df, session.filters) if session.filters else df
    fig, table_rows = build_chart_with_data(chart_spec, filtered)
    return {
        "plotly_json": fig_to_dict(fig),
        "spec": chart_spec.to_dict(),
        "table_data": table_rows,
    }


@router.post("/nlq")
def execute_natural_language_query(req: NLQRequest) -> dict[str, Any]:
    df = session.active_df
    if df is None:
        raise HTTPException(status_code=400, detail="No data loaded.")
    res = query_to_chart(req.query, df, session.active_profiles)
    if not res.success or res.spec is None:
        return {"success": False, "error": res.error or "Failed to parse query"}
    fig, table_rows = build_chart_with_data(res.spec, df)
    return {
        "success": True,
        "spec": res.spec.to_dict(),
        "explanation": res.explanation,
        "provider": res.provider,
        "plotly_json": fig_to_dict(fig),
        "table_data": table_rows,
    }
