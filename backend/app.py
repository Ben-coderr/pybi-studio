"""FastAPI application for PyBI Studio — REST backend."""
from __future__ import annotations

import io
import json
from pathlib import Path
from typing import Any

from fastapi import Body, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, PlainTextResponse
from pydantic import BaseModel

from backend.state import SAMPLE_DIR, session
from core.charts import ChartSpec, build_chart
from core.dashboard import DashboardSpec
from core.filters import FilterSpec, apply_filters
from core.insights import discover_insights
from core.kpis import KPISpec, compute_kpi
from core.loader import load_file
from core.ml import TaskType, detect_task, predict_single, recommend_features, train_model
from core.nlq import query_to_chart
from core.profiler import profile_dataframe
from core.quality import assess_quality
from core.recipe import Recipe, Step
from core.recommender import recommend_charts
from core.report import generate_html_report

app = FastAPI(title="PyBI Studio API", version="2.0.0")

# Enable CORS for Vite frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def fig_to_dict(fig) -> dict[str, Any]:
    return json.loads(fig.to_json())


# --------------------------------------------------------------------------- #
# Pydantic Request Models
# --------------------------------------------------------------------------- #
class StepRequest(BaseModel):
    op: str
    params: dict[str, Any] = {}
    description: str = ""


class OverrideTypeRequest(BaseModel):
    column: str
    target_type: str


class RecommendRequest(BaseModel):
    columns: list[str]


class NLQRequest(BaseModel):
    query: str


class FilterItem(BaseModel):
    column: str
    filter_type: str
    value: Any


class KPIRequest(BaseModel):
    title: str
    column: str
    agg: str = "sum"
    format_str: str = "number"
    prefix: str = ""
    suffix: str = ""


class MLTrainRequest(BaseModel):
    target_col: str
    features: list[str]
    model_name: str = "random_forest"


class MLPredictRequest(BaseModel):
    inputs: dict[str, Any]


# --------------------------------------------------------------------------- #
# System & Status
# --------------------------------------------------------------------------- #
@app.get("/api/status")
def get_status() -> dict[str, Any]:
    has_data = session.working_df is not None
    rows = len(session.working_df) if has_data else 0
    cols = session.working_df.shape[1] if has_data else 0
    return {
        "has_data": has_data,
        "dataset_name": session.dataset_name,
        "rows": rows,
        "cols": cols,
        "recipe_steps": len(session.recipe.steps),
        "kpis_count": len(session.kpis),
        "charts_count": len(session.charts),
    }


@app.post("/api/reset")
def reset_session() -> dict[str, bool]:
    session.raw_df = None
    session.typed_df = None
    session.working_df = None
    session.dataset_name = ""
    session.profiles = []
    session.recipe = Recipe()
    session.kpis = []
    session.charts = []
    session.filters = []
    session.ml_result = None
    return {"success": True}


# --------------------------------------------------------------------------- #
# Data Ingestion & Profiling
# --------------------------------------------------------------------------- #
@app.post("/api/data/sample/{sample_name}")
def load_sample_dataset(sample_name: str) -> dict[str, Any]:
    filename = f"{sample_name}.csv" if not sample_name.endswith(".csv") else sample_name
    path = SAMPLE_DIR / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail=f"Sample '{filename}' not found.")
    raw_bytes = path.read_bytes()
    df, report = load_file(raw_bytes, filename)
    session.set_dataset(filename, df, report)
    return {
        "success": True,
        "dataset_name": filename,
        "rows": len(df),
        "cols": df.shape[1],
        "format": report.file_format,
        "encoding": report.encoding,
        "separator": report.separator,
    }


@app.post("/api/data/upload")
async def upload_dataset(file: UploadFile = File(...)) -> dict[str, Any]:
    contents = await file.read()
    try:
        df, report = load_file(contents, file.filename or "uploaded_data.csv")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    session.set_dataset(file.filename or "uploaded_data.csv", df, report)
    return {
        "success": True,
        "dataset_name": session.dataset_name,
        "rows": len(df),
        "cols": df.shape[1],
        "format": report.file_format,
        "encoding": report.encoding,
        "separator": report.separator,
    }


@app.get("/api/data/preview")
def get_preview(limit: int = 15) -> dict[str, Any]:
    if session.working_df is None:
        return {"rows": [], "columns": [], "total_rows": 0, "total_cols": 0}
    df = session.working_df
    # Clean NaN/Inf for JSON compliance
    clean_df = df.head(limit).replace({float("nan"): None, float("inf"): None, float("-inf"): None})
    records = clean_df.to_dict(orient="records")
    return {
        "rows": records,
        "columns": list(df.columns),
        "total_rows": len(df),
        "total_cols": df.shape[1],
    }


@app.get("/api/data/schema")
def get_schema() -> list[dict[str, Any]]:
    if session.typed_df is None:
        return []
    result = []
    for p in session.profiles:
        result.append({
            "name": p.name,
            "sem_type": p.sem_type.value if hasattr(p.sem_type, "value") else str(p.sem_type),
            "n_unique": p.n_unique,
            "n_missing": p.n_missing,
            "pct_missing": round((p.n_missing / len(session.typed_df)) * 100, 1) if len(session.typed_df) > 0 else 0,
            "sample_values": [str(x) for x in p.examples[:5]],
        })
    return result


@app.post("/api/data/schema/override")
def override_semantic_type(req: OverrideTypeRequest) -> dict[str, bool]:
    session.override_type(req.column, req.target_type)
    return {"success": True}


# --------------------------------------------------------------------------- #
# Quality & Health Score
# --------------------------------------------------------------------------- #
@app.get("/api/quality")
def get_quality_report() -> dict[str, Any]:
    if session.typed_df is None:
        raise HTTPException(status_code=400, detail="No dataset loaded.")
    df_to_assess = session.working_df if session.working_df is not None else session.typed_df
    profiles = profile_dataframe(df_to_assess)
    report = assess_quality(df_to_assess, profiles, session.type_failures)
    cols_missing = [
        {"column": cq.name, "count": cq.n_missing, "pct": cq.pct_missing}
        for cq in report.columns.values()
        if cq.n_missing > 0
    ]
    cols_missing.sort(key=lambda x: x["pct"], reverse=True)

    suggestions = []
    for s in report.suggestions:
        suggestions.append({
            "id": s.id,
            "title": s.title_key,
            "message": s.message_key,
            "kwargs": s.message_kwargs,
            "severity": s.severity,
            "action_params": s.action_params,
        })

    col_details = []
    for cq in report.columns.values():
        col_details.append({
            "name": cq.name,
            "sem_type": cq.sem_type.value if hasattr(cq.sem_type, "value") else str(cq.sem_type),
            "missing": cq.n_missing,
            "pct_missing": cq.pct_missing,
            "outliers": cq.n_outliers,
            "pct_outliers": cq.pct_outliers,
            "unique": cq.n_unique,
            "stats": {k: str(v) for k, v in cq.stats.items()},
        })

    return {
        "health_score": report.health_score,
        "completeness_score": report.completeness_score,
        "uniqueness_score": report.uniqueness_score,
        "validity_score": report.validity_score,
        "consistency_score": report.consistency_score,
        "duplicate_rows": report.n_duplicates,
        "columns_with_missing": cols_missing,
        "suggestions": suggestions,
        "column_details": col_details,
    }


# --------------------------------------------------------------------------- #
# Recipe & Preparation Engine
# --------------------------------------------------------------------------- #
@app.get("/api/recipe")
def get_recipe_timeline() -> dict[str, Any]:
    steps = [s.to_dict() for s in session.recipe.steps]
    return {
        "steps": steps,
        "original_rows": len(session.typed_df) if session.typed_df is not None else 0,
        "prepared_rows": len(session.working_df) if session.working_df is not None else 0,
    }


@app.post("/api/recipe/step")
def add_recipe_step(req: StepRequest) -> dict[str, Any]:
    if session.typed_df is None:
        raise HTTPException(status_code=400, detail="No dataset loaded. Please load a dataset first.")

    op = req.op
    params = dict(req.params)
    params.pop("op", None)

    # Normalize operation aliases
    if op == "drop_column":
        op = "drop_columns"
    elif op == "cast_column":
        op = "cast_type"
    elif op == "clip_outliers":
        op = "cap_outliers"
    elif op == "math_op":
        op = "derive_column"
        col_a = params.pop("col_a", "")
        col_b = params.pop("col_b", "")
        math_op_sign = params.pop("op", "+")
        new_col = params.pop("new_col", "derived")
        params = {"new_column": new_col, "formula": f"{col_a} {math_op_sign} {col_b}"}
    elif op == "extract_date_part":
        op = "extract_date_parts"
        part = params.pop("part", "year")
        col = params.get("column", "")
        params = {"column": col, "parts": [part]}

    # Drop NA support for 'subset' or single 'column' parameter
    if op == "drop_na":
        if "subset" in params and "columns" not in params:
            params["columns"] = params.pop("subset")
        elif "column" in params and "columns" not in params:
            col_val = params.pop("column")
            params["columns"] = [col_val] if col_val else []

    try:
        step = session.recipe.add_step(op, params, description=req.description)
        session.recompute_working_df()
        rows_count = len(session.working_df) if session.working_df is not None else 0
        return {"success": True, "step": step.to_dict(), "rows": rows_count}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.delete("/api/recipe/step/{step_id}")
def remove_recipe_step(step_id: str) -> dict[str, bool]:
    session.recipe.remove_step(step_id)
    session.recompute_working_df()
    return {"success": True}


@app.patch("/api/recipe/step/{step_id}/toggle")
def toggle_recipe_step(step_id: str, enabled: bool) -> dict[str, bool]:
    session.recipe.toggle_step(step_id, enabled)
    session.recompute_working_df()
    return {"success": True}


@app.post("/api/recipe/step/{step_id}/move")
def move_recipe_step(step_id: str, direction: int) -> dict[str, bool]:
    session.recipe.move_step(step_id, direction)
    session.recompute_working_df()
    return {"success": True}


@app.post("/api/recipe/undo")
def undo_recipe_step() -> dict[str, bool]:
    session.recipe.undo()
    session.recompute_working_df()
    return {"success": True}


@app.delete("/api/recipe/clear")
def clear_recipe() -> dict[str, bool]:
    session.recipe.steps.clear()
    session.recompute_working_df()
    return {"success": True}


@app.get("/api/recipe/export")
def export_recipe() -> dict[str, Any]:
    return {"json": session.recipe.to_json()}


@app.post("/api/recipe/import")
def import_recipe(recipe_json: str) -> dict[str, Any]:
    try:
        new_recipe = Recipe.from_json(recipe_json)
        if session.typed_df is not None:
            valid, issues = new_recipe.validate(session.typed_df)
            if not valid:
                raise HTTPException(status_code=400, detail=f"Validation failed: {', '.join(issues)}")
        session.recipe = new_recipe
        session.recompute_working_df()
        return {"success": True, "steps_count": len(new_recipe.steps)}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


# --------------------------------------------------------------------------- #
# Visualizations, Recommender & NLQ
# --------------------------------------------------------------------------- #
@app.post("/api/charts/recommend")
def get_chart_recommendations(req: RecommendRequest) -> list[dict[str, Any]]:
    if session.working_df is None:
        return []
    recs = recommend_charts(req.columns, session.working_df, session.profiles)
    result = []
    for r in recs:
        fig = build_chart(r.spec, session.working_df)
        result.append({
            "chart_type": r.chart_type,
            "title": r.title,
            "score": r.score,
            "reason": r.reason_text,
            "spec": r.spec.to_dict(),
            "plotly_json": fig_to_dict(fig),
        })
    return result


@app.post("/api/charts/build")
def build_plotly_chart(spec: dict[str, Any] = Body(...)) -> dict[str, Any]:
    if session.working_df is None:
        raise HTTPException(status_code=400, detail="No data loaded.")
    chart_spec = ChartSpec.from_dict(spec)
    # Apply filters if provided
    filtered = apply_filters(session.working_df, session.filters) if session.filters else session.working_df
    fig = build_chart(chart_spec, filtered)
    return {"plotly_json": fig_to_dict(fig), "spec": chart_spec.to_dict()}


@app.post("/api/charts/nlq")
def execute_natural_language_query(req: NLQRequest) -> dict[str, Any]:
    if session.working_df is None:
        raise HTTPException(status_code=400, detail="No data loaded.")
    res = query_to_chart(req.query, session.working_df, session.profiles)
    if not res.success or res.spec is None:
        return {"success": False, "error": res.error or "Failed to parse query"}
    fig = build_chart(res.spec, session.working_df)
    return {
        "success": True,
        "spec": res.spec.to_dict(),
        "explanation": res.explanation,
        "provider": res.provider,
        "plotly_json": fig_to_dict(fig),
    }


# --------------------------------------------------------------------------- #
# Dashboard, KPIs & Standalone Export
# --------------------------------------------------------------------------- #
@app.get("/api/dashboard")
def get_dashboard() -> dict[str, Any]:
    filtered = apply_filters(session.working_df, session.filters) if session.working_df is not None else None
    kpi_results = []
    for k in session.kpis:
        res = compute_kpi(k, filtered)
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
        "name": f"{session.dataset_name} Dashboard",
        "kpis": kpi_results,
        "charts": chart_results,
        "filters": [f.to_dict() for f in session.filters],
    }


@app.post("/api/dashboard/kpi")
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


@app.delete("/api/dashboard/kpi/{idx}")
def remove_dashboard_kpi(idx: int) -> dict[str, bool]:
    if 0 <= idx < len(session.kpis):
        session.kpis.pop(idx)
        return {"success": True}
    raise HTTPException(status_code=404, detail="KPI index not found.")


@app.post("/api/dashboard/chart/pin")
def pin_chart_to_dashboard(chart: dict[str, Any] = Body(...)) -> dict[str, Any]:
    spec = ChartSpec.from_dict(chart)
    session.charts.append(spec)
    return {"success": True, "charts_count": len(session.charts)}


@app.delete("/api/dashboard/chart/{idx}")
def unpin_chart_from_dashboard(idx: int) -> dict[str, bool]:
    if 0 <= idx < len(session.charts):
        session.charts.pop(idx)
        return {"success": True}
    raise HTTPException(status_code=404, detail="Chart index not found.")


@app.post("/api/dashboard/filters")
def update_filters(filters: list[FilterItem]) -> dict[str, Any]:
    session.filters = [
        FilterSpec(column=f.column, filter_type=f.filter_type, value=f.value)
        for f in filters
    ]
    return {"success": True, "active_filters": len(session.filters)}


@app.get("/api/dashboard/export/html", response_class=HTMLResponse)
def export_html_report() -> HTMLResponse:
    if session.working_df is None:
        raise HTTPException(status_code=400, detail="No data loaded.")
    dash_spec = DashboardSpec(
        name=f"{session.dataset_name} Dashboard",
        kpis=session.kpis,
        charts=session.charts,
        filters=session.filters,
        recipe=session.recipe,
    )
    filtered = apply_filters(session.working_df, session.filters) if session.filters else session.working_df
    html = generate_html_report(dash_spec, filtered, session.dataset_name)
    return HTMLResponse(content=html)


@app.get("/api/dashboard/export/csv", response_class=PlainTextResponse)
def export_filtered_csv() -> PlainTextResponse:
    if session.working_df is None:
        raise HTTPException(status_code=400, detail="No data loaded.")
    filtered = apply_filters(session.working_df, session.filters) if session.filters else session.working_df
    csv_str = filtered.to_csv(index=False)
    return PlainTextResponse(content=csv_str, media_type="text/csv")


# --------------------------------------------------------------------------- #
# Automated Insights Engine
# --------------------------------------------------------------------------- #
@app.get("/api/insights")
def get_insights() -> list[dict[str, Any]]:
    if session.working_df is None or len(session.working_df) < 5:
        return []
    insights = discover_insights(session.working_df, session.profiles)
    result = []
    for ins in insights:
        fig = build_chart(ins.chart_spec, session.working_df)
        result.append({
            "title": ins.title,
            "category": ins.category.value,
            "importance": ins.importance_score,
            "description": ins.description,
            "spec": ins.chart_spec.to_dict(),
            "plotly_json": fig_to_dict(fig),
        })
    return result


# --------------------------------------------------------------------------- #
# Explainable Machine Learning
# --------------------------------------------------------------------------- #
@app.get("/api/ml/config")
def get_ml_config() -> dict[str, Any]:
    if session.working_df is None or len(session.working_df) < 10:
        return {"ready": False, "columns": []}
    cols = list(session.working_df.columns)
    default_target = cols[-1] if cols else ""
    prof = next((p for p in session.profiles if p.name == default_target), None)
    sem = prof.sem_type if prof else None
    task_type = detect_task(default_target, session.working_df, sem)
    rec_features = recommend_features(default_target, session.working_df, session.profiles)

    return {
        "ready": True,
        "columns": cols,
        "default_target": default_target,
        "task_type": task_type.value,
        "recommended_features": rec_features,
    }


@app.post("/api/ml/detect-task")
def detect_ml_task(target_col: str) -> dict[str, Any]:
    if session.working_df is None:
        raise HTTPException(status_code=400, detail="No data loaded.")
    prof = next((p for p in session.profiles if p.name == target_col), None)
    sem = prof.sem_type if prof else None
    task_type = detect_task(target_col, session.working_df, sem)
    rec_features = recommend_features(target_col, session.working_df, session.profiles)
    return {
        "target": target_col,
        "task_type": task_type.value,
        "recommended_features": rec_features,
    }


@app.post("/api/ml/train")
def train_ml_model(req: MLTrainRequest) -> dict[str, Any]:
    if session.working_df is None:
        raise HTTPException(status_code=400, detail="No data loaded.")
    try:
        prof = next((p for p in session.profiles if p.name == req.target_col), None)
        sem = prof.sem_type if prof else None
        task_type = detect_task(req.target_col, session.working_df, sem)
        res = train_model(
            df=session.working_df,
            target_col=req.target_col,
            feature_cols=req.features,
            task_type=task_type,
            model_name=req.model_name,
        )
        session.ml_result = res
        return {
            "success": True,
            "task_type": res.task_type.value,
            "metrics": res.metrics,
            "baseline_metrics": res.baseline_metrics,
            "feature_importances": res.feature_importances,
            "importance_summary": res.importance_summary,
            "plain_language_takeaway": res.plain_language_takeaway,
            "classes": res.classes,
            "confusion_matrix": res.confusion_matrix,
            "actual_vs_predicted": res.actual_vs_predicted,
        }
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/ml/predict")
def predict_single_row(req: MLPredictRequest) -> dict[str, Any]:
    if session.ml_result is None:
        raise HTTPException(status_code=400, detail="No trained model in session.")
    try:
        pred = predict_single(session.ml_result, req.inputs)
        return {"success": True, "prediction": pred, "target": session.ml_result.target_col}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))
