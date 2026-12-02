"""Dashboard, KPIs, Cross-Filters, .pybi.json Persistence, and HTML/CSV Export routes."""
from __future__ import annotations

import copy
from typing import Any

import pandas as pd
from fastapi import APIRouter, Body, HTTPException, Query
from fastapi.responses import HTMLResponse, PlainTextResponse, Response

from backend.schemas import ChartRenameRequest, FilterItem, KPIRequest
from backend.routers import attachment_header
from backend.state import fig_to_dict, session
from core.charts import ChartSpec, build_chart
from core.dashboard import DashboardSpec
from core.filters import FilterError, FilterSpec, apply_filters, validate_filters
from core.kpis import KPISpec, compute_kpi
from core.profiler import SemType
from core.recommender import recommend_charts, suggest_dimension, suggest_measure
from core.report import generate_html_report

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


def _get_filter_options(df: pd.DataFrame) -> list[dict[str, Any]]:
    """Return top categorical columns and their unique values for interactive filter chips."""
    options = []
    for p in session.active_profiles:
        if p.name not in df.columns:
            continue
        if p.sem_type in (SemType.CATEGORICAL, SemType.BOOLEAN) and 2 <= df[p.name].nunique(dropna=True) <= 15:
            vals = [str(v) for v in df[p.name].dropna().value_counts().head(12).index]
            options.append({"column": p.name, "values": vals})
            if len(options) >= 4:
                break
    return options


@router.get("")
def get_dashboard() -> dict[str, Any]:
    df = session.active_df
    filtered = apply_filters(df, session.filters) if df is not None else None
    total_rows = len(df) if df is not None else 0
    filtered_rows = len(filtered) if filtered is not None else 0

    kpi_results = []
    for k in session.kpis:
        res = compute_kpi(k, filtered if filtered is not None else pd.DataFrame())
        kpi_results.append({
            "spec": k.to_dict(),
            "title": res.title,
            "value": res.value,
            "formatted": res.formatted_value,
            "agg": res.agg,
        })

    chart_results = []
    if filtered is not None:
        for c in session.charts:
            fig = build_chart(c, filtered)
            chart_results.append({
                "spec": c.to_dict(),
                "plotly_json": fig_to_dict(fig),
            })

    return {
        "name": f"{session.dataset_name or 'Workspace'} Dashboard",
        "total_rows": total_rows,
        "filtered_rows": filtered_rows,
        "kpis": kpi_results,
        "charts": chart_results,
        "filters": [f.to_dict() for f in session.filters],
        "filter_options": _get_filter_options(df) if df is not None else [],
    }


@router.post("/kpi")
def add_dashboard_kpi(kpi: KPIRequest) -> dict[str, Any]:
    spec = KPISpec(
        title=kpi.title,
        column=kpi.column,
        agg=kpi.agg,
        format_str=kpi.format_str,
        prefix=kpi.prefix,
        suffix=kpi.suffix,
    )
    session.kpis.append(spec)
    return {"success": True, "kpis_count": len(session.kpis)}


@router.delete("/kpi/{idx}")
def remove_dashboard_kpi(idx: int) -> dict[str, bool]:
    if 0 <= idx < len(session.kpis):
        session.kpis.pop(idx)
        return {"success": True}
    raise HTTPException(status_code=404, detail="KPI index not found.")


@router.post("/chart/pin")
def pin_chart_to_dashboard(chart: dict[str, Any] = Body(...)) -> dict[str, Any]:
    spec = ChartSpec.from_dict(chart)
    session.charts.append(spec)
    return {"success": True, "charts_count": len(session.charts)}


@router.delete("/chart/{idx}")
def unpin_chart_from_dashboard(idx: int) -> dict[str, bool]:
    if 0 <= idx < len(session.charts):
        session.charts.pop(idx)
        return {"success": True}
    raise HTTPException(status_code=404, detail="Chart index not found.")


@router.post("/chart/{idx}/move")
def move_dashboard_chart(idx: int, direction: int = Query(...)) -> dict[str, bool]:
    target = idx + direction
    if 0 <= idx < len(session.charts) and 0 <= target < len(session.charts):
        session.charts[idx], session.charts[target] = session.charts[target], session.charts[idx]
        return {"success": True}
    raise HTTPException(status_code=400, detail="Invalid chart move index.")


@router.post("/chart/{idx}/duplicate")
def duplicate_dashboard_chart(idx: int) -> dict[str, Any]:
    if 0 <= idx < len(session.charts):
        cloned = ChartSpec.from_dict(copy.deepcopy(session.charts[idx].to_dict()))
        cloned.id = ChartSpec(chart_type=cloned.chart_type).id
        cloned.title = f"{cloned.title} (Copy)" if cloned.title else "Chart (Copy)"
        session.charts.insert(idx + 1, cloned)
        return {"success": True, "charts_count": len(session.charts)}
    raise HTTPException(status_code=404, detail="Chart index not found.")


@router.patch("/chart/{idx}")
def rename_dashboard_chart(idx: int, req: ChartRenameRequest) -> dict[str, bool]:
    if 0 <= idx < len(session.charts):
        session.charts[idx].title = req.title
        return {"success": True}
    raise HTTPException(status_code=404, detail="Chart index not found.")


@router.post("/starter")
def generate_starter_dashboard() -> dict[str, Any]:
    """Automatically generate sensible starter KPIs and charts for the current dataset."""
    df = session.active_df
    if df is None or df.empty:
        raise HTTPException(status_code=400, detail="No dataset loaded.")

    profs = session.active_profiles
    num_cols = [p.name for p in profs if p.sem_type == SemType.NUMERIC and p.name in df.columns]
    cat_cols = [p.name for p in profs if p.sem_type in (SemType.CATEGORICAL, SemType.BOOLEAN) and p.name in df.columns]
    dt_cols = [p.name for p in profs if p.sem_type == SemType.DATETIME and p.name in df.columns]

    measure, agg = suggest_measure(df, profs)
    dim = suggest_dimension(df, profs)
    dim2 = suggest_dimension(df, profs, exclude=(dim,) if dim else ())
    agg_word = "Total" if agg == "sum" else "Average"

    if not session.kpis:
        session.kpis.append(KPISpec(title="Total Records", column="(rows)", agg="count", format_str="integer"))
        if measure:
            session.kpis.append(KPISpec(title=f"{agg_word} {measure}", column=measure, agg=agg))
            if agg == "sum":
                session.kpis.append(KPISpec(title=f"Average {measure} per record", column=measure, agg="mean"))
        if dim:
            session.kpis.append(KPISpec(title=f"Distinct {dim}", column=dim, agg="distinct", format_str="integer"))

    added = 0
    if dim:
        if measure:
            spec = ChartSpec(chart_type="bar", x=dim, y=measure, aggregation=agg, sort_by="y_desc",
                             title=f"{agg_word} {measure} by {dim}")
        else:
            spec = ChartSpec(chart_type="bar", x=dim, aggregation="count", sort_by="y_desc", top_n=12,
                             title=f"Records by {dim}")
        session.charts.append(spec)
        added += 1
    if dt_cols:
        session.charts.append(ChartSpec(
            chart_type="line", x=dt_cols[0], y=measure, aggregation=agg if measure else "count", sort_by="x_asc",
            title=f"{agg_word} {measure} over time" if measure else "Records over time",
        ))
        added += 1
    elif measure and len(num_cols) >= 2:
        other = next(c for c in num_cols if c != measure)
        recs = recommend_charts([other, measure], df, profs)
        if recs:
            session.charts.append(recs[0].spec)
            added += 1
    if dim2 and measure and agg == "sum":
        session.charts.append(ChartSpec(chart_type="donut", x=dim2, y=measure, aggregation="sum",
                                        title=f"Share of {measure} by {dim2}"))
        added += 1

    return {"success": True, "kpis_count": len(session.kpis), "charts_count": len(session.charts), "added_charts": added}


@router.post("/filters")
def update_filters(filters: list[FilterItem]) -> dict[str, Any]:
    specs = [FilterSpec(column=f.column, filter_type=f.filter_type, value=f.value) for f in filters]
    if session.active_df is not None:
        try:
            validate_filters(session.active_df, specs)
        except FilterError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
    session.filters = specs
    return {"success": True, "active_filters": len(session.filters)}


@router.delete("/clear")
def clear_dashboard() -> dict[str, bool]:
    session.kpis = []
    session.charts = []
    session.filters = []
    return {"success": True}


@router.get("/export/json")
def export_dashboard_json() -> Response:
    dash_spec = DashboardSpec(
        name=f"{session.dataset_name or 'PyBI'} Dashboard",
        kpis=session.kpis,
        charts=session.charts,
        filters=session.filters,
        recipe=session.recipe,
    )
    base = (session.dataset_name or "dashboard").rsplit(".", 1)[0].replace(" ", "_")
    return Response(
        content=dash_spec.to_json(),
        media_type="application/json",
        headers=attachment_header(f"{base}.pybi.json"),
    )


@router.post("/import/json")
def import_dashboard_json(payload: dict[str, Any] = Body(...)) -> dict[str, Any]:
    """Load a .pybi.json DashboardSpec and apply its recipe, KPIs, filters, and charts."""
    try:
        dash = DashboardSpec.from_dict(payload)
        if session.typed_df is not None and len(dash.recipe.steps) > 0:
            valid, issues = dash.recipe.validate(session.typed_df)
            if not valid:
                raise HTTPException(status_code=400, detail=f"Recipe schema mismatch: {', '.join(issues)}")
        session.recipe = dash.recipe
        session.kpis = dash.kpis
        session.charts = dash.charts
        session.filters = dash.filters
        session.use_cleaned = True
        session.recompute_working_df()
        return {
            "success": True,
            "name": dash.name,
            "kpis_count": len(dash.kpis),
            "charts_count": len(dash.charts),
            "recipe_steps": len(dash.recipe.steps),
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/export/html", response_class=HTMLResponse)
def export_html_report(dark: bool = Query(False), accent: str = Query("#0f766e")) -> HTMLResponse:
    df = session.active_df
    if df is None:
        raise HTTPException(status_code=400, detail="No data loaded.")
    dash_spec = DashboardSpec(
        name=f"{session.dataset_name} Dashboard",
        kpis=session.kpis,
        charts=session.charts,
        filters=session.filters,
        recipe=session.recipe,
    )
    filtered = apply_filters(df, session.filters) if session.filters else df
    html = generate_html_report(dash_spec, filtered, session.dataset_name, dark_mode=dark, accent_hex=accent)
    return HTMLResponse(content=html)


@router.get("/export/csv", response_class=PlainTextResponse)
def export_filtered_csv() -> PlainTextResponse:
    df = session.active_df
    if df is None:
        raise HTTPException(status_code=400, detail="No data loaded.")
    filtered = apply_filters(df, session.filters) if session.filters else df
    return PlainTextResponse(content=filtered.to_csv(index=False), media_type="text/csv")
