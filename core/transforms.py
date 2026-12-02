"""Registry of pure-Python data transformation primitives.

Every operation is deterministic, non-destructive (returns a new DataFrame),
and serializable via JSON parameters.
"""
from __future__ import annotations

import ast
import re
from typing import Any, Callable

import numpy as np
import pandas as pd

from core.profiler import SemType, to_boolean, to_datetime, to_numeric_like


class TransformError(Exception):
    """Raised when a transform cannot be applied."""


def drop_na(df: pd.DataFrame, columns: list[str] | None = None, how: str = "any") -> pd.DataFrame:
    """Drop rows containing missing values."""
    cols = None
    if columns:
        cols = [c for c in columns if c in df.columns]
        if not cols:
            raise TransformError(f"None of the columns {list(columns)} exist")
    return df.dropna(subset=cols, how=how).reset_index(drop=True)


def _fill_single_column(series: pd.Series, strategy: str, value: Any) -> pd.Series:
    if strategy in ("constant", "custom"):
        if value is not None and value != "":
            fill_val = value
        elif pd.api.types.is_numeric_dtype(series):
            fill_val = 0
        else:
            fill_val = "Unknown"
    elif strategy == "zero":
        fill_val = 0
    elif strategy == "mean":
        num = pd.to_numeric(series, errors="coerce")
        if num.dropna().empty:
            return series
        fill_val = float(num.mean())
    elif strategy == "median":
        num = pd.to_numeric(series, errors="coerce")
        if num.dropna().empty:
            return series
        fill_val = float(num.median())
    elif strategy == "mode":
        mode_vals = series.mode()
        fill_val = mode_vals.iloc[0] if not mode_vals.empty else ""
    elif strategy in ("ffill", "forward_fill"):
        return series.ffill()
    elif strategy in ("bfill", "backward_fill"):
        return series.bfill()
    else:
        raise TransformError(f"Unknown fill strategy '{strategy}'")
    return series.fillna(fill_val)


def fill_na(
    df: pd.DataFrame,
    column: str,
    strategy: str = "mean",
    value: Any = None,
) -> pd.DataFrame:
    """Fill missing values in a column (or '(all)' columns) using a strategy or constant."""
    res = df.copy()
    if column in ("(all)", "*", ""):
        for col in res.columns:
            if res[col].isna().any():
                if strategy in ("mean", "median") and not pd.api.types.is_numeric_dtype(res[col]):
                    continue
                res[col] = _fill_single_column(res[col], strategy, value)
        return res

    if column not in res.columns:
        raise TransformError(f"Column '{column}' not in dataset")

    res[column] = _fill_single_column(res[column], strategy, value)
    return res


def drop_duplicates(df: pd.DataFrame, subset: list[str] | None = None, keep: str = "first") -> pd.DataFrame:
    """Remove duplicate rows."""
    cols = [c for c in (subset or []) if c in df.columns] or None
    return df.drop_duplicates(subset=cols, keep=keep).reset_index(drop=True)


def drop_columns(df: pd.DataFrame, columns: list[str]) -> pd.DataFrame:
    """Drop one or more columns."""
    valid_cols = [c for c in columns if c in df.columns]
    return df.drop(columns=valid_cols)


def rename_column(df: pd.DataFrame, old_name: str, new_name: str) -> pd.DataFrame:
    """Rename a column safely."""
    if old_name not in df.columns:
        raise TransformError(f"Column '{old_name}' not in dataset")
    if not new_name or (new_name in df.columns and new_name != old_name):
        raise TransformError(f"Invalid or duplicate column name '{new_name}'")
    return df.rename(columns={old_name: new_name})


def cast_type(
    df: pd.DataFrame,
    column: str,
    target_type: str,
    date_format: str | None = None,
) -> pd.DataFrame:
    """Cast a column to another semantic or pandas type."""
    if column not in df.columns:
        raise TransformError(f"Column '{column}' not in dataset")

    res = df.copy()
    s = res[column]
    t = target_type.lower().strip()

    if t in (SemType.NUMERIC, "numeric", "float", "number"):
        res[column] = to_numeric_like(s)
    elif t in ("int", "integer"):
        res[column] = to_numeric_like(s).round().astype("Int64")
    elif t in (SemType.CATEGORICAL, "categorical", "string", "str", SemType.TEXT, "text"):
        res[column] = s.astype("string")
    elif t in (SemType.BOOLEAN, "boolean", "bool"):
        res[column] = to_boolean(s)
    elif t in (SemType.DATETIME, "datetime", "date"):
        res[column] = to_datetime(s, date_format)
    else:
        try:
            res[column] = s.astype(target_type)
        except Exception as exc:
            raise TransformError(f"Failed to cast '{column}' to {target_type}: {exc}") from exc

    return res


def filter_rows(
    df: pd.DataFrame,
    column: str,
    operator: str,
    value: Any = None,
) -> pd.DataFrame:
    """Filter rows based on column conditions."""
    if column not in df.columns:
        raise TransformError(f"Column '{column}' not in dataset")

    op_aliases = {
        "eq": "==",
        "equals": "==",
        "ne": "!=",
        "not_equals": "!=",
        "gt": ">",
        "greater_than": ">",
        "lt": "<",
        "less_than": "<",
        "ge": ">=",
        "le": "<=",
        "isna": "is_null",
        "notna": "not_null",
    }
    operator = op_aliases.get(str(operator).strip(), str(operator).strip())
    s = df[column]

    if operator == "==":
        if pd.api.types.is_numeric_dtype(s) and value is not None:
            try:
                mask = pd.to_numeric(s, errors="coerce") == float(value)
            except (TypeError, ValueError):
                mask = s.astype(str) == str(value)
        else:
            mask = s.astype(str) == str(value)
    elif operator == "!=":
        if pd.api.types.is_numeric_dtype(s) and value is not None:
            try:
                mask = pd.to_numeric(s, errors="coerce") != float(value)
            except (TypeError, ValueError):
                mask = s.astype(str) != str(value)
        else:
            mask = s.astype(str) != str(value)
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
        mask = s.astype(str).isin([str(v) for v in val_list])
    elif operator == "not_in":
        val_list = value if isinstance(value, list) else [v.strip() for v in str(value).split(",")]
        mask = ~s.astype(str).isin([str(v) for v in val_list])
    elif operator == "is_null":
        mask = s.isna()
    elif operator == "not_null":
        mask = s.notna()
    else:
        raise TransformError(f"Unknown filter operator '{operator}'")

    return df[mask.fillna(False)].reset_index(drop=True)


def cap_outliers(
    df: pd.DataFrame,
    column: str,
    method: str = "iqr",
    lower: float | None = None,
    upper: float | None = None,
    factor: float = 1.5,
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
            lower = q25 - factor * iqr if lower is None else lower
            upper = q75 + factor * iqr if upper is None else upper

    if lower is not None or upper is not None:
        res[column] = s.clip(lower=lower, upper=upper)

    return res


MAX_EXPONENT = 10
_BACKTICK_NAME = re.compile(r"`[^`]+`")


def _is_small_constant(node: ast.AST) -> bool:
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.USub, ast.UAdd)):
        node = node.operand
    return (
        isinstance(node, ast.Constant)
        and isinstance(node.value, (int, float))
        and abs(node.value) <= MAX_EXPONENT
    )


def _validate_safe_formula(formula: str) -> None:
    """Validate that formula contains only safe arithmetic AST nodes.

    Column names containing spaces must be wrapped in backticks (pandas eval
    syntax). Exponents are limited to small constants so a formula such as
    ``9**9**9**9`` cannot hang the server computing a gigantic integer.
    """
    try:
        tree = ast.parse(_BACKTICK_NAME.sub("_col", formula), mode="eval")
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
        if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Pow) and not _is_small_constant(node.right):
            raise TransformError(f"Exponents must be a constant between -{MAX_EXPONENT} and {MAX_EXPONENT}")


def derive_column(df: pd.DataFrame, new_column: str, formula: str) -> pd.DataFrame:
    """Derive a new column using a safe AST-validated arithmetic formula."""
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
    new_column: str | None = None,
    n_bins: int = 4,
    strategy: str = "equal_width",
    labels: list[str] | None = None,
    bins: int | None = None,
) -> pd.DataFrame:
    """Discretize a numeric column into categorical interval bins."""
    if column not in df.columns:
        raise TransformError(f"Column '{column}' not in dataset")
    target_col = new_column or f"{column}_bin"
    bucket_count = int(bins if bins is not None else n_bins)
    bucket_count = max(2, min(20, bucket_count))

    res = df.copy()
    s = pd.to_numeric(res[column], errors="coerce")
    bin_labels = labels if (labels and len(labels) == bucket_count) else None

    try:
        if strategy == "quantile":
            res[target_col] = pd.qcut(s, q=bucket_count, labels=bin_labels, duplicates="drop").astype("string")
        else:
            res[target_col] = pd.cut(s, bins=bucket_count, labels=bin_labels).astype("string")
    except Exception as exc:
        raise TransformError(f"Binning failed: {exc}") from exc

    return res


def extract_date_parts(
    df: pd.DataFrame,
    column: str,
    parts: list[str] | None = None,
) -> pd.DataFrame:
    """Extract temporal features (year, month, day, dayofweek, hour, quarter) from datetime."""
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
    if "dayofweek" in wanted or "weekday" in wanted:
        res[f"{column}_weekday"] = s.dt.day_name()
    if "hour" in wanted:
        res[f"{column}_hour"] = s.dt.hour
    if "quarter" in wanted:
        res[f"{column}_quarter"] = s.dt.quarter
    if "year_month" in wanted:
        res[f"{column}_year_month"] = s.dt.strftime("%Y-%m")

    return res


def replace_value(
    df: pd.DataFrame,
    column: str,
    old_value: Any,
    new_value: Any,
) -> pd.DataFrame:
    """Replace exact occurrences of old_value with new_value in column."""
    if column not in df.columns:
        raise TransformError(f"Column '{column}' not in dataset")
    res = df.copy()
    if pd.api.types.is_numeric_dtype(res[column]):
        try:
            old_cast = float(old_value)
            new_cast = float(new_value) if new_value != "" else np.nan
            res[column] = res[column].replace(old_cast, new_cast)
            return res
        except (TypeError, ValueError):
            pass
    res[column] = res[column].replace(old_value, new_value)
    return res


def strip_whitespace(
    df: pd.DataFrame,
    column: str,
    case_mode: str = "none",
) -> pd.DataFrame:
    """Trim whitespace and optionally normalize casing ('lower', 'upper', 'title')."""
    if column not in df.columns:
        raise TransformError(f"Column '{column}' not in dataset")
    res = df.copy()
    s = res[column].astype("string").str.strip()
    if case_mode == "lower":
        s = s.str.lower()
    elif case_mode == "upper":
        s = s.str.upper()
    elif case_mode == "title":
        s = s.str.title()
    res[column] = s
    return res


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
    "replace_value": replace_value,
    "strip_whitespace": strip_whitespace,
}
