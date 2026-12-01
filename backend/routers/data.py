"""Data ingestion, SQLite/Excel source switching, paginated explorer, and export routes."""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from fastapi import APIRouter, File, HTTPException, Query, Response, UploadFile

from backend.schemas import (
    OverrideTypeRequest,
    SQLiteQueryRequest,
    SwitchSourceRequest,
    ToggleCleanedRequest,
)
from backend.routers import attachment_header
from backend.state import SAMPLE_DIR, session
from core.loader import LoaderError, export_dataframe, load_file, query_sqlite
from core.profiler import compute_correlation_matrix, inspect_column, profile_dataframe

router = APIRouter(prefix="/api/data", tags=["data"])


def _load_report_payload(report) -> dict[str, Any]:
    return {
        "format": report.file_format,
        "encoding": report.encoding,
        "separator": report.separator,
        "decimal": report.decimal,
        "sheet": report.sheet,
        "sheets": report.sheets,
        "sqlite_table": report.sqlite_table,
        "tables": report.tables,
        "warnings": [{"key": k, "params": p} for k, p in report.warnings],
    }


@router.post("/sample/{sample_name}")
def load_sample_dataset(sample_name: str) -> dict[str, Any]:
    filename = f"{sample_name}.csv" if not sample_name.endswith(".csv") else sample_name
    path = SAMPLE_DIR / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail=f"Sample '{filename}' not found.")
    raw_bytes = path.read_bytes()
    df, report = load_file(raw_bytes, filename)
    session.set_dataset(filename, df, report, raw_bytes=raw_bytes)
    return {
        "success": True,
        "dataset_name": filename,
        "rows": len(df),
        "cols": df.shape[1],
        **_load_report_payload(report),
    }


@router.post("/upload")
async def upload_dataset(
    file: UploadFile = File(...),
    sheet: str | None = Query(None),
    table: str | None = Query(None),
) -> dict[str, Any]:
    contents = await file.read()
    filename = file.filename or "uploaded_data.csv"
    try:
        df, report = load_file(contents, filename, sheet=sheet, table=table)
    except LoaderError as exc:
        raise HTTPException(status_code=400, detail=f"{exc.key}: {exc.params}" if exc.params else exc.key)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    session.set_dataset(filename, df, report, raw_bytes=contents)
    return {
        "success": True,
        "dataset_name": session.dataset_name,
        "rows": len(df),
        "cols": df.shape[1],
        **_load_report_payload(report),
    }


@router.post("/switch-source")
def switch_source(req: SwitchSourceRequest) -> dict[str, Any]:
    """Switch Excel sheet or SQLite table on the currently uploaded file."""
    if session.raw_bytes is None or not session.dataset_name:
        raise HTTPException(status_code=400, detail="No uploaded file buffer available to switch source.")
    try:
        df, report = load_file(session.raw_bytes, session.dataset_name, sheet=req.sheet, table=req.table)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    session.set_dataset(session.dataset_name, df, report, raw_bytes=session.raw_bytes)
    return {
        "success": True,
        "dataset_name": session.dataset_name,
        "rows": len(df),
        "cols": df.shape[1],
        **_load_report_payload(report),
    }


@router.post("/sqlite/query")
def run_sqlite_query(req: SQLiteQueryRequest) -> dict[str, Any]:
    """Run a read-only SELECT query on the uploaded SQLite database."""
    if session.raw_bytes is None or not session.load_report or session.load_report.file_format != "sqlite":
        raise HTTPException(status_code=400, detail="Upload a SQLite (.db/.sqlite) database first.")
    try:
        df = query_sqlite(session.raw_bytes, req.query)
    except LoaderError as exc:
        raise HTTPException(status_code=400, detail=f"{exc.key}: {exc.params}" if exc.params else exc.key)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    if req.apply_as_dataset and not df.empty:
        session.set_dataset(f"{session.dataset_name} (SQL)", df, session.load_report, raw_bytes=session.raw_bytes)

    clean = df.head(50).copy()
    for c in clean.columns:
        if pd.api.types.is_datetime64_any_dtype(clean[c]):
            clean[c] = clean[c].astype(str)
    clean = clean.replace({np.nan: None, np.inf: None, -np.inf: None})
    return {
        "success": True,
        "columns": list(df.columns),
        "rows": clean.to_dict(orient="records"),
        "total_rows": len(df),
        "applied": req.apply_as_dataset,
    }


@router.post("/toggle-cleaned")
def toggle_cleaned_mode(req: ToggleCleanedRequest) -> dict[str, Any]:
    """Switch non-destructively between cleaned working dataset and original typed dataset."""
    if session.typed_df is None:
        raise HTTPException(status_code=400, detail="No dataset loaded.")
    session.use_cleaned = req.use_cleaned
    session.invalidate_cache()
    active = session.active_df
    return {
        "success": True,
        "use_cleaned": session.use_cleaned,
        "rows": len(active) if active is not None else 0,
        "cols": active.shape[1] if active is not None else 0,
    }


@router.get("/metadata")
def get_metadata() -> dict[str, Any]:
    if session.load_report is None:
        return {"loaded": False}
    return {
        "loaded": True,
        "dataset_name": session.dataset_name,
        "use_cleaned": session.use_cleaned,
        "original_rows": len(session.typed_df) if session.typed_df is not None else 0,
        "working_rows": len(session.working_df) if session.working_df is not None else 0,
        "type_failures": session.type_failures,
        **_load_report_payload(session.load_report),
    }


@router.get("/preview")
def get_preview(
    limit: int | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=5, le=250),
    search: str = Query(""),
    sort_by: str | None = Query(None),
    sort_asc: bool = Query(True),
) -> dict[str, Any]:
    df = session.active_df
    if df is None:
        return {
            "rows": [],
            "columns": [],
            "total_rows": 0,
            "filtered_rows": 0,
            "total_cols": 0,
            "page": 1,
            "total_pages": 1,
        }

    view_df = df
    if search.strip():
        q = search.strip().lower()
        mask = pd.Series(False, index=view_df.index)
        for c in view_df.columns:
            mask |= view_df[c].astype(str).str.lower().str.contains(q, regex=False, na=False)
        view_df = view_df[mask]

    if sort_by and sort_by in view_df.columns:
        view_df = view_df.sort_values(by=sort_by, ascending=sort_asc, na_position="last")

    filtered_total = len(view_df)
    if limit is not None and not search and not sort_by and page == 1:
        eff_size = limit
        sliced = view_df.head(limit)
        total_pages = max(1, (filtered_total + eff_size - 1) // eff_size)
    else:
        eff_size = page_size
        total_pages = max(1, (filtered_total + eff_size - 1) // eff_size)
        safe_page = min(page, total_pages)
        start = (safe_page - 1) * eff_size
        sliced = view_df.iloc[start : start + eff_size]
        page = safe_page

    clean_df = sliced.copy()
    for c in clean_df.columns:
        if pd.api.types.is_datetime64_any_dtype(clean_df[c]):
            clean_df[c] = clean_df[c].astype(str)
    clean_df = clean_df.astype(object).where(clean_df.notna(), None)
    records = clean_df.to_dict(orient="records")

    return {
        "rows": records,
        "columns": list(df.columns),
        "total_rows": len(df),
        "filtered_rows": filtered_total,
        "total_cols": df.shape[1],
        "page": page,
        "page_size": eff_size,
        "total_pages": total_pages,
    }


@router.get("/schema")
def get_schema() -> list[dict[str, Any]]:
    df = session.active_df
    if df is None:
        return []
    profiles = session.active_profiles
    total = len(df)
    result = []
    for p in profiles:
        result.append({
            "name": p.name,
            "sem_type": p.sem_type.value if hasattr(p.sem_type, "value") else str(p.sem_type),
            "dtype": p.dtype,
            "n_unique": p.n_unique,
            "n_missing": p.n_missing,
            "pct_missing": round((p.n_missing / total) * 100, 1) if total > 0 else 0.0,
            "sample_values": [str(x) for x in p.examples[:5]],
        })
    return result


@router.post("/schema/override")
def override_semantic_type(req: OverrideTypeRequest) -> dict[str, bool]:
    session.override_type(req.column, req.target_type)
    return {"success": True}


@router.post("/schema/reset")
def reset_semantic_types() -> dict[str, bool]:
    session.reset_types()
    return {"success": True}


@router.get("/profiles")
def get_profiles_and_correlations() -> dict[str, Any]:
    """Return detailed per-column statistical profiles and Pearson correlation matrix."""
    df = session.active_df
    if df is None:
        raise HTTPException(status_code=400, detail="No dataset loaded.")

    profiles = session.active_profiles
    col_cards = []
    for p in profiles:
        info = inspect_column(df, p.name, p.sem_type, bins=10)
        col_cards.append({
            "name": p.name,
            "sem_type": p.sem_type.value,
            "missing": info["missing"],
            "pct_missing": info["pct_missing"],
            "unique": info["unique"],
            "stats": info["stats"],
            "top_values": info["top_values"][:3],
        })

    if session._cached_corr and session._cached_corr[0] == session.cache_version:
        corr_data = session._cached_corr[1]
    else:
        corr_data = compute_correlation_matrix(df)
        session._cached_corr = (session.cache_version, corr_data)

    return {
        "total_rows": len(df),
        "total_cols": df.shape[1],
        "profiles": col_cards,
        "correlation": corr_data,
    }


@router.get("/inspect/{column}")
def inspect_single_column(column: str) -> dict[str, Any]:
    df = session.active_df
    if df is None:
        raise HTTPException(status_code=400, detail="No dataset loaded.")
    if column not in df.columns:
        raise HTTPException(status_code=404, detail=f"Column '{column}' not found.")
    prof = next((p for p in session.active_profiles if p.name == column), None)
    return inspect_column(df, column, prof.sem_type if prof else None, bins=12)


@router.get("/export")
def export_dataset(format: str = Query("csv")) -> Response:
    df = session.active_df
    if df is None:
        raise HTTPException(status_code=400, detail="No dataset loaded.")
    base_name = (session.dataset_name or "pybi_dataset").rsplit(".", 1)[0].replace(" ", "_")
    payload, media_type, ext = export_dataframe(df, fmt=format, table_name=base_name)
    return Response(
        content=payload,
        media_type=media_type,
        headers=attachment_header(f"{base_name}_export.{ext}"),
    )
