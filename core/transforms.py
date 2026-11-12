"""Registry of data transformation operations for PyBI Studio.

Each operation is a pure Python function: df -> new_df.
Operations are safe, deterministic, and serializable to JSON parameters.
"""
from __future__ import annotations

import ast
from typing import Any, Callable

import numpy as np
import pandas as pd

from core.profiler import SemType, to_boolean, to_datetime, to_numeric_like


class TransformError(Exception):
    """Raised when a transform cannot be applied."""


# --------------------------------------------------------------------------- #
# 1. Missing values & Duplicates
# --------------------------------------------------------------------------- #
def drop_na(df: pd.DataFrame, columns: list[str] | None = None, how: str = "any") -> pd.DataFrame:
    """Drop rows containing missing values."""
    cols = [c for c in (columns or []) if c in df.columns] or None
    return df.dropna(subset=cols, how=how).reset_index(drop=True)


def fill_na(
    df: pd.DataFrame,
    column: str,
    strategy: str = "mean",
    value: Any = None,
) -> pd.DataFrame:
    """Fill missing values in a column using a strategy or constant."""
    if column not in df.columns:
        raise TransformError(f"Column '{column}' not in dataset")

    res = df.copy()
    s = res[column]

    if strategy == "constant":
        fill_val = value
    elif strategy == "mean":
        num = pd.to_numeric(s, errors="coerce")
        fill_val = float(num.mean()) if not num.dropna().empty else 0.0
    elif strategy == "median":
        num = pd.to_numeric(s, errors="coerce")
        fill_val = float(num.median()) if not num.dropna().empty else 0.0
    elif strategy == "mode":
        mode_vals = s.mode()
        fill_val = mode_vals.iloc[0] if not mode_vals.empty else ""
    elif strategy == "ffill":
        res[column] = s.ffill()
        return res
    elif strategy == "bfill":
        res[column] = s.bfill()
        return res
    else:
        raise TransformError(f"Unknown fill strategy '{strategy}'")

    res[column] = s.fillna(fill_val)
    return res


def drop_duplicates(df: pd.DataFrame, subset: list[str] | None = None, keep: str = "first") -> pd.DataFrame:
    """Remove duplicate rows."""
    cols = [c for c in (subset or []) if c in df.columns] or None
    return df.drop_duplicates(subset=cols, keep=keep).reset_index(drop=True)


# --------------------------------------------------------------------------- #
# 2. Columns & Types
# --------------------------------------------------------------------------- #
def drop_columns(df: pd.DataFrame, columns: list[str]) -> pd.DataFrame:
    """Drop one or more columns."""
    valid_cols = [c for c in columns if c in df.columns]
    return df.drop(columns=valid_cols)


def rename_column(df: pd.DataFrame, old_name: str, new_name: str) -> pd.DataFrame:
    """Rename a single column."""
    if old_name not in df.columns:
        raise TransformError(f"Column '{old_name}' not in dataset")
    if not new_name or new_name in df.columns and new_name != old_name:
        raise TransformError(f"Invalid or duplicate column name '{new_name}'")
    return df.rename(columns={old_name: new_name})


def cast_type(
    df: pd.DataFrame,
    column: str,
    target_type: str,
    date_format: str | None = None,
) -> pd.DataFrame:
    """Cast a column to another semantic/pandas type."""
    if column not in df.columns:
        raise TransformError(f"Column '{column}' not in dataset")

    res = df.copy()
    s = res[column]

    if target_type == SemType.NUMERIC or target_type == "numeric":
        res[column] = to_numeric_like(s)
    elif target_type == SemType.CATEGORICAL or target_type == "categorical":
        res[column] = s.astype("string")
    elif target_type == SemType.BOOLEAN or target_type == "boolean":
        res[column] = to_boolean(s)
    elif target_type == SemType.DATETIME or target_type == "datetime":
        res[column] = to_datetime(s, date_format)
    elif target_type == SemType.TEXT or target_type == "text":
        res[column] = s.astype("string")
    else:
        try:
            res[column] = s.astype(target_type)
        except Exception as exc:
            raise TransformError(f"Failed to cast '{column}' to {target_type}: {exc}") from exc

    return res


# --------------------------------------------------------------------------- #
# 3. Filtering
# --------------------------------------------------------------------------- #
def filter_rows(
    df: pd.DataFrame,
    column: str,
    operator: str,
    value: Any = None,
) -> pd.DataFrame:
    """Filter rows based on column conditions."""
    if column not in df.columns:
        raise TransformError(f"Column '{column}' not in dataset")

    s = df[column]

    if operator == "==":
        mask = s == value
    elif operator == "!=":
        mask = s != value
    elif operator == ">":
        mask = pd.to_numeric(s, errors="coerce") > float(value)
    elif operator == "<":
        mask = pd.to_numeric(s, errors="coerce") < float(value)
    elif operator == ">=":
        mask = pd.to_numeric(s, errors="coerce") >= float(value)
    elif operator == "<=":
        mask = pd.to_numeric(s, errors="coerce") <= float(value)
    elif operator == "contains":
        mask = s.astype("string").str.contains(str(value), case=False, na=False)
    elif operator == "not_contains":
        mask = ~s.astype("string").str.contains(str(value), case=False, na=False)
    elif operator == "in":
        val_list = value if isinstance(value, list) else [v.strip() for v in str(value).split(",")]
        mask = s.isin(val_list)
    elif operator == "not_in":
        val_list = value if isinstance(value, list) else [v.strip() for v in str(value).split(",")]
        mask = ~s.isin(val_list)
    elif operator == "is_null":
        mask = s.isna()
    elif operator == "not_null":
        mask = s.notna()
    else:
        raise TransformError(f"Unknown filter operator '{operator}'")

    return df[mask.fillna(False)].reset_index(drop=True)


# --------------------------------------------------------------------------- #
# 4. Outliers, Binning, Dates & Formulas
# --------------------------------------------------------------------------- #
def cap_outliers(
    df: pd.DataFrame,
    column: str,
    method: str = "iqr",
    lower: float | None = None,
    upper: float | None = None,
) -> pd.DataFrame:
    """Cap/clip extreme values to boundary thresholds."""
    if column not in df.columns:
        raise TransformError(f"Column '{column}' not in dataset")

    res = df.copy()
    s = pd.to_numeric(res[column], errors="coerce")

    if method == "iqr" and (lower is None or upper is None):
        clean = s.dropna()
        if len(clean) >= 4:
            q25 = float(clean.quantile(0.25))
            q75 = float(clean.quantile(0.75))
            iqr = q75 - q25
            lower = q25 - 1.5 * iqr if lower is None else lower
            upper = q75 + 1.5 * iqr if upper is None else upper

    if lower is not None or upper is not None:
        res[column] = s.clip(lower=lower, upper=upper)

    return res


def _validate_safe_formula(formula: str) -> None:
    """Validate that formula contains only safe arithmetic nodes and column names."""
    try:
        tree = ast.parse(formula, mode="eval")
    except Exception as exc:
        raise TransformError(f"Syntax error in formula '{formula}': {exc}") from exc

    allowed_nodes = (
        ast.Expression,
        ast.BinOp,
        ast.UnaryOp,
        ast.Name,
        ast.Load,
        ast.Constant,
        ast.Add,
        ast.Sub,
        ast.Mult,
        ast.Div,
        ast.FloorDiv,
        ast.Mod,
        ast.Pow,
        ast.USub,
        ast.UAdd,
    )
    for node in ast.walk(tree):
        if not isinstance(node, allowed_nodes):
            raise TransformError(f"Disallowed expression node in formula: {type(node).__name__}")


def derive_column(df: pd.DataFrame, new_column: str, formula: str) -> pd.DataFrame:
    """Derive a new column using a safe mathematical formula."""
    if not new_column:
        raise TransformError("Derived column name cannot be empty")
    _validate_safe_formula(formula)

    res = df.copy()
    try:
        res[new_column] = res.eval(formula, engine="python")
    except Exception as exc:
        raise TransformError(f"Error evaluating formula '{formula}': {exc}") from exc
    return res


def bin_column(
    df: pd.DataFrame,
    column: str,
    new_column: str,
    n_bins: int = 4,
    strategy: str = "equal_width",
    labels: list[str] | None = None,
) -> pd.DataFrame:
    """Discretize numeric column into bins."""
    if column not in df.columns:
        raise TransformError(f"Column '{column}' not in dataset")
    if not new_column:
        raise TransformError("New column name cannot be empty")

    res = df.copy()
    s = pd.to_numeric(res[column], errors="coerce")

    # If labels provided, ensure count matches n_bins
    bin_labels = labels if (labels and len(labels) == n_bins) else None

    try:
        if strategy == "quantile":
            res[new_column] = pd.qcut(s, q=n_bins, labels=bin_labels, duplicates="drop").astype("string")
        else:
            res[new_column] = pd.cut(s, bins=n_bins, labels=bin_labels).astype("string")
    except Exception as exc:
        raise TransformError(f"Binning failed: {exc}") from exc

    return res


def extract_date_parts(
    df: pd.DataFrame,
    column: str,
    parts: list[str] | None = None,
) -> pd.DataFrame:
    """Extract temporal features (year, month, day, dayofweek, hour) from a datetime column."""
    if column not in df.columns:
        raise TransformError(f"Column '{column}' not in dataset")

    res = df.copy()
    s = pd.to_datetime(res[column], errors="coerce")
    wanted = parts or ["year", "month", "day", "dayofweek"]

    if "year" in wanted:
        res[f"{column}_year"] = s.dt.year
    if "month" in wanted:
        res[f"{column}_month"] = s.dt.month
    if "day" in wanted:
        res[f"{column}_day"] = s.dt.day
    if "dayofweek" in wanted:
        res[f"{column}_weekday"] = s.dt.day_name()
    if "hour" in wanted:
        res[f"{column}_hour"] = s.dt.hour
    if "quarter" in wanted:
        res[f"{column}_quarter"] = s.dt.quarter

    return res


# --------------------------------------------------------------------------- #
# Transform Registry
# --------------------------------------------------------------------------- #
TRANSFORM_REGISTRY: dict[str, Callable[..., pd.DataFrame]] = {
    "drop_na": drop_na,
    "fill_na": fill_na,
    "drop_duplicates": drop_duplicates,
    "drop_columns": drop_columns,
    "rename_column": rename_column,
    "cast_type": cast_type,
    "filter_rows": filter_rows,
    "cap_outliers": cap_outliers,
    "derive_column": derive_column,
    "bin_column": bin_column,
    "extract_date_parts": extract_date_parts,
}
