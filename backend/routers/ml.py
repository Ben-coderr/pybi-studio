"""Explainable Machine Learning, Benchmarking, Clustering, and Batch Prediction routes."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, File, HTTPException, Response, UploadFile

from backend.schemas import (
    MLClusterRequest,
    MLCompareRequest,
    MLPredictRequest,
    MLTrainRequest,
)
from backend.routers import attachment_header
from backend.state import session
from core.loader import load_file
from core.ml import (
    ML_MODEL_GUIDE,
    TaskType,
    compare_models,
    detect_task,
    predict_batch,
    predict_single_detailed,
    recommend_features,
    run_clustering,
    train_model,
)
from core.profiler import SemType

router = APIRouter(prefix="/api/ml", tags=["ml"])


class MLCompareSplitRequest(MLCompareRequest):
    """Compare request that also honours the chronological split used by /train."""

    chronological: bool = False
    time_column: str | None = None


@router.get("/guide")
def get_ml_guide() -> list[dict[str, Any]]:
    return ML_MODEL_GUIDE


@router.get("/config")
def get_ml_config() -> dict[str, Any]:
    df = session.active_df
    if df is None or len(df) < 10:
        return {"ready": False, "columns": [], "numeric_columns": [], "datetime_columns": []}

    cols = list(df.columns)
    profs = session.active_profiles
    numeric_cols = [p.name for p in profs if p.sem_type == SemType.NUMERIC and p.name in cols]
    datetime_cols = [p.name for p in profs if p.sem_type == SemType.DATETIME and p.name in cols]

    default_target = cols[-1] if cols else ""
    prof = next((p for p in profs if p.name == default_target), None)
    task_type = detect_task(default_target, df, prof.sem_type if prof else None)
    rec_features = recommend_features(default_target, df, profs)

    return {
        "ready": True,
        "columns": cols,
        "numeric_columns": numeric_cols,
        "datetime_columns": datetime_cols,
        "default_target": default_target,
        "task_type": task_type.value,
        "recommended_features": rec_features,
    }


@router.post("/detect-task")
def detect_ml_task(target_col: str) -> dict[str, Any]:
    df = session.active_df
    if df is None:
        raise HTTPException(status_code=400, detail="No data loaded.")
    profs = session.active_profiles
    prof = next((p for p in profs if p.name == target_col), None)
    task_type = detect_task(target_col, df, prof.sem_type if prof else None)
    rec_features = recommend_features(target_col, df, profs)
    return {
        "target": target_col,
        "task_type": task_type.value,
        "recommended_features": rec_features,
    }


@router.post("/train")
def train_ml_model(req: MLTrainRequest) -> dict[str, Any]:
    df = session.active_df
    if df is None:
        raise HTTPException(status_code=400, detail="No data loaded.")
    try:
        profs = session.active_profiles
        prof = next((p for p in profs if p.name == req.target_col), None)
        task_type = detect_task(req.target_col, df, prof.sem_type if prof else None)
        res = train_model(
            df=df,
            target_col=req.target_col,
            feature_cols=req.features,
            task_type=task_type,
            model_name=req.model_name,
            test_size=req.test_size,
            random_state=req.random_state,
            chronological=req.chronological,
            time_column=req.time_column,
        )
        session.ml_result = res
        return {
            "success": True,
            "task_type": res.task_type.value,
            "model_name": res.model_name,
            "target_col": res.target_col,
            "features": res.features,
            "metrics": res.metrics,
            "train_metrics": res.train_metrics,
            "baseline_metrics": res.baseline_metrics,
            "feature_importances": res.feature_importances,
            "importance_summary": res.importance_summary,
            "plain_language_takeaway": res.plain_language_takeaway,
            "split_info": res.split_info,
            "classes": res.classes,
            "confusion_matrix": res.confusion_matrix,
            "actual_vs_predicted": res.actual_vs_predicted,
            "test_samples": res.test_samples,
            "verdict": res.verdict,
            "importance_available": res.importance_available,
        }
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/compare")
def compare_ml_models(req: MLCompareSplitRequest) -> dict[str, Any]:
    df = session.active_df
    if df is None:
        raise HTTPException(status_code=400, detail="No data loaded.")
    try:
        profs = session.active_profiles
        prof = next((p for p in profs if p.name == req.target_col), None)
        task_type = (
            TaskType(req.task_type)
            if req.task_type in ("regression", "classification")
            else detect_task(req.target_col, df, prof.sem_type if prof else None)
        )
        models = compare_models(
            df=df,
            target_col=req.target_col,
            feature_cols=req.features,
            task_type=task_type,
            test_size=req.test_size,
            random_state=req.random_state,
            chronological=req.chronological,
            time_column=req.time_column,
        )
        return {
            "task_type": task_type.value,
            "models": models,
            "ranked_by": "r2" if task_type == TaskType.REGRESSION else "f1_macro",
        }
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/cluster")
def cluster_ml_data(req: MLClusterRequest) -> dict[str, Any]:
    df = session.active_df
    if df is None:
        raise HTTPException(status_code=400, detail="No data loaded.")
    try:
        return run_clustering(df=df, features=req.features, k=req.k, random_state=req.random_state)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/predict")
def predict_single_row(req: MLPredictRequest) -> dict[str, Any]:
    if session.ml_result is None:
        raise HTTPException(status_code=400, detail="No trained model in session.")
    try:
        out = predict_single_detailed(session.ml_result, req.inputs)
        return {"success": True, "target": session.ml_result.target_col, **out}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/predict-batch")
async def predict_batch_file(file: UploadFile = File(...)) -> Response:
    if session.ml_result is None:
        raise HTTPException(status_code=400, detail="Train a model first before batch scoring.")
    raw = await file.read()
    try:
        batch_df, _ = load_file(raw, file.filename or "batch.csv")
        scored = predict_batch(session.ml_result, batch_df)
        csv_bytes = scored.to_csv(index=False).encode("utf-8")
        out_name = f"scored_{(file.filename or 'batch').rsplit('.', 1)[0]}.csv"
        return Response(
            content=csv_bytes,
            media_type="text/csv",
            headers=attachment_header(out_name),
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))
