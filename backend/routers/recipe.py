"""Preparation Recipe & Transformation Timeline API routes."""
from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Body, HTTPException

from backend.schemas import StepRequest
from backend.state import session
from core.recipe import Recipe


def _quote(name: str) -> str:
    """Quote a column name for a pandas-eval formula (handles spaces/accents)."""
    return name if name.isidentifier() else f"`{name}`"


def _operand(value: Any) -> str:
    text = str(value)
    try:
        float(text)
        return text
    except ValueError:
        return _quote(text)

router = APIRouter(prefix="/api/recipe", tags=["recipe"])


@router.get("")
def get_recipe_timeline() -> dict[str, Any]:
    steps = [{**s.to_dict(), "error": session.step_errors.get(s.id)} for s in session.recipe.steps]
    return {
        "steps": steps,
        "original_rows": len(session.typed_df) if session.typed_df is not None else 0,
        "prepared_rows": len(session.working_df) if session.working_df is not None else 0,
        "original_cols": session.typed_df.shape[1] if session.typed_df is not None else 0,
        "prepared_cols": session.working_df.shape[1] if session.working_df is not None else 0,
        "use_cleaned": session.use_cleaned,
    }


@router.post("/step")
def add_recipe_step(req: StepRequest) -> dict[str, Any]:
    if session.typed_df is None:
        raise HTTPException(status_code=400, detail="No dataset loaded. Please load a dataset first.")

    op = req.op
    params = dict(req.params)
    params.pop("op", None)

    if op == "drop_column":
        op = "drop_columns"
        if "column" in params and "columns" not in params:
            col_val = params.pop("column")
            params["columns"] = [col_val] if col_val else []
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
        params = {"new_column": new_col, "formula": f"{_operand(col_a)} {math_op_sign} {_operand(col_b)}"}
    elif op == "extract_date_part":
        op = "extract_date_parts"
        part = params.pop("part", "year")
        col = params.get("column", "")
        params = {"column": col, "parts": [part]}
    elif op == "extract_date_parts":
        if "part" in params and "parts" not in params:
            params["parts"] = [params.pop("part")]
        params.pop("new_column", None)

    if op == "derive_column" and "formula" not in params and "col_a" in params:
        sym_map = {"add": "+", "sub": "-", "mul": "*", "div": "/"}
        col_a = params.pop("col_a", "")
        raw_op = params.pop("operation", "add")
        sym = sym_map.get(raw_op, raw_op)
        col_b = params.pop("col_b", None)
        const_b = params.pop("const_b", None)
        rhs = _operand(col_b) if col_b else str(const_b if const_b is not None else 0)
        new_col = params.pop("new_column", f"{col_a}_{raw_op}")
        params = {"new_column": new_col, "formula": f"{_operand(col_a)} {sym} {rhs}"}

    if op == "strip_whitespace" and "case" in params and "case_mode" not in params:
        params["case_mode"] = params.pop("case")

    if op == "drop_na":
        if "subset" in params and "columns" not in params:
            params["columns"] = params.pop("subset")
        elif "column" in params and "columns" not in params:
            col_val = params.pop("column")
            params["columns"] = [col_val] if col_val else []

    if op == "bin_column" and "bins" in params and "n_bins" not in params:
        params["n_bins"] = params.pop("bins")

    try:
        step = session.recipe.add_step(op, params, description=req.description)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    session.use_cleaned = True
    session.recompute_working_df()
    error = session.step_errors.get(step.id)
    if error:
        # Never keep a step that silently does nothing: roll it back and report why.
        session.recipe.remove_step(step.id)
        session.recompute_working_df()
        raise HTTPException(status_code=400, detail=f"Step could not be applied: {error}")
    rows_count = len(session.working_df) if session.working_df is not None else 0
    return {"success": True, "step": step.to_dict(), "rows": rows_count}


@router.delete("/step/{step_id}")
def remove_recipe_step(step_id: str) -> dict[str, bool]:
    session.recipe.remove_step(step_id)
    session.recompute_working_df()
    return {"success": True}


@router.patch("/step/{step_id}/toggle")
def toggle_recipe_step(step_id: str, enabled: bool) -> dict[str, bool]:
    session.recipe.toggle_step(step_id, enabled)
    session.recompute_working_df()
    return {"success": True}


@router.post("/step/{step_id}/move")
def move_recipe_step(step_id: str, direction: int) -> dict[str, bool]:
    session.recipe.move_step(step_id, direction)
    session.recompute_working_df()
    return {"success": True}


@router.post("/undo")
def undo_recipe_step() -> dict[str, bool]:
    session.recipe.undo()
    session.recompute_working_df()
    return {"success": True}


@router.delete("/clear")
def clear_recipe() -> dict[str, bool]:
    session.recipe.steps.clear()
    session.recompute_working_df()
    return {"success": True}


@router.get("/export")
def export_recipe() -> dict[str, Any]:
    return {"json": session.recipe.to_json()}


@router.post("/import")
def import_recipe(payload: Any = Body(...)) -> dict[str, Any]:
    """Import and validate a JSON recipe (accepts raw JSON string or wrapped object)."""
    try:
        if isinstance(payload, str):
            new_recipe = Recipe.from_json(payload)
        elif isinstance(payload, dict):
            if "recipe_json" in payload:
                raw = payload["recipe_json"]
                new_recipe = Recipe.from_json(raw) if isinstance(raw, str) else Recipe.from_dict(raw)
            else:
                new_recipe = Recipe.from_dict(payload)
        else:
            raise ValueError("Invalid recipe payload")

        if session.typed_df is not None:
            valid, issues = new_recipe.validate(session.typed_df)
            if not valid:
                raise HTTPException(status_code=400, detail=f"Validation failed: {', '.join(issues)}")
        session.recipe = new_recipe
        session.use_cleaned = True
        session.recompute_working_df()
        return {"success": True, "steps_count": len(new_recipe.steps)}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))
