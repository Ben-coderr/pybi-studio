"""Semantic type profiling, deep column inspection, and correlation computation.

Pure Python analytical logic (zero UI/web imports).
"""
from __future__ import annotations

import math
import re
from dataclasses import dataclass
from enum import StrEnum
from typing import Any

import numpy as np
import pandas as pd


class SemType(StrEnum):
    NUMERIC = "numeric"
    CATEGORICAL = "categorical"
    DATETIME = "datetime"
    BOOLEAN = "boolean"
    ID = "id"
    TEXT = "text"


TRUE_TOKENS = {"true", "yes", "y", "t", "1", "1.0", "oui", "vrai"}
FALSE_TOKENS = {"false", "no", "n", "f", "0", "0.0", "non", "faux"}

DATE_FORMATS = [
    "%Y-%m-%d",
    "%Y-%m-%d %H:%M",
    "%Y-%m-%d %H:%M:%S",
    "%Y-%m-%dT%H:%M:%S",
    "%Y/%m/%d",
    "%d/%m/%Y",
    "%d/%m/%Y %H:%M",
    "%d-%m-%Y",
    "%d.%m.%Y",
    "%m/%d/%Y",
    "%Y-%m",
]

ID_NAME_PATTERN = re.compile(r"(^id$|^id[_\s-]|[_\s-]id$|uuid|^code$|[_\s-]code$|^ref$)", re.IGNORECASE)

PARSE_THRESHOLD = 0.9
MAX_CATEGORIES = 50
LONG_TEXT_CHARS = 50


@dataclass
class ColumnProfile:
    name: str
    dtype: str
    sem_type: SemType
    n_missing: int
    pct_missing: float
    n_unique: int
    examples: list[str]
    date_format: str | None = None


def to_numeric_like(series: pd.Series) -> pd.Series:
    """Convert numeric strings such as '1 200,50', '12%', ' 3.5 ' to numbers."""
    if pd.api.types.is_numeric_dtype(series) and not pd.api.types.is_bool_dtype(series):
        return series
    text = series.astype("string").str.strip()
    text = text.str.replace(r"[\s\u00a0\u202f'%]", "", regex=True)
    has_dot = text.str.contains(".", regex=False).fillna(False)
    has_comma = text.str.contains(",", regex=False).fillna(False)

    # Both separators: whichever comes last is the decimal mark ("1.234,56" / "1,234.56").
    both = has_dot & has_comma
    comma_last = text.str.rfind(",") > text.str.rfind(".")
    text = text.mask(both & comma_last, text.str.replace(".", "", regex=False).str.replace(",", ".", regex=False))
    text = text.mask(both & ~comma_last, text.str.replace(",", "", regex=False))

    # Only commas: thousands grouping if every such value looks like "12,345,678",
    # otherwise the comma is a decimal mark ("3,5").
    comma_only = has_comma & ~has_dot
    if comma_only.any():
        grouped = text[comma_only].str.fullmatch(r"[-+]?\d{1,3}(,\d{3})+").fillna(False)
        if grouped.all():
            text = text.mask(comma_only, text.str.replace(",", "", regex=False))
        else:
            text = text.mask(comma_only, text.str.replace(",", ".", regex=False))

    # Only dots: several dots means thousands grouping ("1.234.567").
    dot_only = has_dot & ~has_comma
    multi_dot = dot_only & text.str.fullmatch(r"[-+]?\d{1,3}(\.\d{3}){2,}").fillna(False)
    text = text.mask(multi_dot, text.str.replace(".", "", regex=False))
    return pd.to_numeric(text, errors="coerce")


def to_boolean(series: pd.Series) -> pd.Series:
    """Map yes/no-like tokens to nullable boolean."""
    tokens = series.astype("string").str.strip().str.lower()
    mapped = tokens.map(lambda v: True if v in TRUE_TOKENS else False if v in FALSE_TOKENS else pd.NA)
    return mapped.astype("boolean")


def to_datetime(series: pd.Series, date_format: str | None) -> pd.Series:
    if pd.api.types.is_datetime64_any_dtype(series):
        return series
    return pd.to_datetime(series, format=date_format or "mixed", errors="coerce")


def _share_converted(original: pd.Series, converted: pd.Series) -> float:
    non_missing = original.notna().sum()
    return converted.notna().sum() / non_missing if non_missing else 0.0


def _looks_boolean(values: pd.Series) -> bool:
    distinct = set(values.astype("string").str.strip().str.lower().unique())
    return (
        len(distinct) == 2
        and distinct <= (TRUE_TOKENS | FALSE_TOKENS)
        and bool(distinct & TRUE_TOKENS)
        and bool(distinct & FALSE_TOKENS)
    )


def detect_date_format(values: pd.Series) -> str | None:
    """Return the first known format that parses >= 90% of sample values, or None."""
    sample = values.astype("string").str.strip().head(500)
    if sample.empty or not sample.str.contains(r"\d", regex=True).all() or sample.str.len().min() < 6:
        return None
    for fmt in DATE_FORMATS:
        parsed = pd.to_datetime(sample, format=fmt, errors="coerce")
        if _share_converted(sample, parsed) >= PARSE_THRESHOLD:
            return fmt
    return None


def infer_semantic_type(series: pd.Series) -> tuple[SemType, str | None]:
    """Return (semantic type, date format if parsed from text)."""
    values = series.dropna()
    if values.empty:
        return SemType.TEXT, None
    n_unique = values.nunique()
    unique_ratio = n_unique / len(values)
    looks_like_id_name = bool(ID_NAME_PATTERN.search(str(series.name)))

    if pd.api.types.is_bool_dtype(series):
        return SemType.BOOLEAN, None
    if pd.api.types.is_datetime64_any_dtype(series):
        return SemType.DATETIME, None
    if pd.api.types.is_numeric_dtype(series):
        if _looks_boolean(values):
            return SemType.BOOLEAN, None
        if looks_like_id_name and unique_ratio > 0.95:
            return SemType.ID, None
        return SemType.NUMERIC, None

    if _looks_boolean(values):
        return SemType.BOOLEAN, None
    date_format = detect_date_format(values)
    if date_format:
        return SemType.DATETIME, date_format
    if _share_converted(values, to_numeric_like(values)) >= 0.95:
        return SemType.NUMERIC, None
    if looks_like_id_name and unique_ratio > 0.95:
        return SemType.ID, None
    if values.astype("string").str.len().mean() > LONG_TEXT_CHARS:
        return SemType.TEXT, None
    if n_unique <= MAX_CATEGORIES or unique_ratio <= 0.5:
        return SemType.CATEGORICAL, None
    if unique_ratio == 1.0:
        return SemType.ID, None
    return SemType.TEXT, None


def profile_column(series: pd.Series) -> ColumnProfile:
    sem_type, date_format = infer_semantic_type(series)
    n_missing = int(series.isna().sum())
    examples = [str(v) for v in series.dropna().unique()[:5]]
    return ColumnProfile(
        name=str(series.name),
        dtype=str(series.dtype),
        sem_type=sem_type,
        n_missing=n_missing,
        pct_missing=round(100 * n_missing / len(series), 2) if len(series) else 0.0,
        n_unique=int(series.nunique()),
        examples=examples,
        date_format=date_format,
    )


def profile_dataframe(df: pd.DataFrame) -> list[ColumnProfile]:
    return [profile_column(df[col]) for col in df.columns]


def apply_types(
    df: pd.DataFrame,
    types: dict[str, SemType | str],
    date_formats: dict[str, str | None] | None = None,
) -> tuple[pd.DataFrame, dict[str, int]]:
    """Convert each column to its target semantic type and report conversion losses."""
    date_formats = date_formats or {}
    out = df.copy()
    failures: dict[str, int] = {}
    for col, sem in types.items():
        if col not in out.columns:
            continue
        original = out[col]
        sem = SemType(sem)
        if sem == SemType.NUMERIC:
            converted = to_numeric_like(original)
        elif sem == SemType.DATETIME:
            converted = to_datetime(original, date_formats.get(col))
        elif sem == SemType.BOOLEAN:
            converted = to_boolean(original)
        else:
            if pd.api.types.is_float_dtype(original) and (original.dropna() % 1 == 0).all():
                original = original.astype("Int64")
            converted = original.astype("string")
        lost = int(original.notna().sum() - converted.notna().sum())
        if lost > 0:
            failures[col] = lost
        out[col] = converted
    return out, failures


def profiles_to_frame(profiles: list[ColumnProfile]) -> pd.DataFrame:
    """Tabular view of column profiles."""
    return pd.DataFrame(
        {
            "column": [p.name for p in profiles],
            "type": [p.sem_type.value for p in profiles],
            "storage": [p.dtype for p in profiles],
            "pct_missing": [p.pct_missing for p in profiles],
            "n_unique": [p.n_unique for p in profiles],
            "examples": [", ".join(p.examples) for p in profiles],
        }
    )


def _safe_float(val: Any) -> float | None:
    try:
        f = float(val)
        return None if (math.isnan(f) or math.isinf(f)) else round(f, 4)
    except Exception:
        return None


def inspect_column(
    df: pd.DataFrame,
    col: str,
    sem_type: SemType | None = None,
    bins: int = 12,
) -> dict[str, Any]:
    """Compute deep statistical profile and distribution bins for one column."""
    if col not in df.columns:
        raise ValueError(f"Column '{col}' not found")

    s = df[col]
    if sem_type is None:
        sem_type, _ = infer_semantic_type(s)

    total = len(df)
    n_missing = int(s.isna().sum())
    n_valid = total - n_missing
    n_unique = int(s.nunique(dropna=True))

    result: dict[str, Any] = {
        "name": col,
        "sem_type": sem_type.value,
        "dtype": str(s.dtype),
        "count": n_valid,
        "missing": n_missing,
        "pct_missing": round((n_missing / total) * 100, 2) if total else 0.0,
        "unique": n_unique,
        "pct_unique": round((n_unique / total) * 100, 2) if total else 0.0,
        "stats": {},
        "distribution": {"labels": [], "counts": [], "kind": "categorical"},
        "top_values": [],
    }

    if sem_type == SemType.NUMERIC or (pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s)):
        nums = pd.to_numeric(s, errors="coerce").dropna().astype(float)
        if not nums.empty:
            q1 = float(nums.quantile(0.25))
            q3 = float(nums.quantile(0.75))
            iqr = q3 - q1
            result["stats"] = {
                "min": _safe_float(nums.min()),
                "q1": _safe_float(q1),
                "median": _safe_float(nums.median()),
                "mean": _safe_float(nums.mean()),
                "q3": _safe_float(q3),
                "max": _safe_float(nums.max()),
                "std": _safe_float(nums.std()) if len(nums) > 1 else 0.0,
                "sum": _safe_float(nums.sum()),
                "iqr": _safe_float(iqr),
                "skew": _safe_float(nums.skew()) if len(nums) > 2 else 0.0,
            }
            n_bins = min(bins, max(3, int(round(np.sqrt(len(nums))))))
            counts, edges = np.histogram(nums, bins=n_bins)
            labels = [f"{edges[i]:.2g} – {edges[i + 1]:.2g}" for i in range(len(counts))]
            result["distribution"] = {
                "labels": labels,
                "counts": [int(c) for c in counts],
                "kind": "histogram",
            }
    elif sem_type == SemType.DATETIME or pd.api.types.is_datetime64_any_dtype(s):
        dt = pd.to_datetime(s, errors="coerce").dropna()
        if not dt.empty:
            result["stats"] = {
                "min_date": str(dt.min()),
                "max_date": str(dt.max()),
                "span_days": int((dt.max() - dt.min()).days),
            }
            counts = dt.dt.to_period("M").value_counts().sort_index().head(24)
            result["distribution"] = {
                "labels": [str(k) for k in counts.index],
                "counts": [int(v) for v in counts.values],
                "kind": "timeline",
            }
    else:
        vc = s.dropna().astype(str).value_counts().head(12)
        top_vals = [
            {
                "value": str(k),
                "count": int(v),
                "pct": round((int(v) / n_valid) * 100, 2) if n_valid else 0.0,
            }
            for k, v in vc.items()
        ]
        result["top_values"] = top_vals
        if top_vals:
            result["stats"] = {
                "top_category": top_vals[0]["value"],
                "top_count": top_vals[0]["count"],
                "top_pct": top_vals[0]["pct"],
            }
        result["distribution"] = {
            "labels": [item["value"] for item in top_vals],
            "counts": [item["count"] for item in top_vals],
            "kind": "categorical",
        }

    return result


def compute_correlation_matrix(df: pd.DataFrame, max_cols: int = 15) -> dict[str, Any]:
    """Compute Pearson correlation matrix across numeric columns."""
    num_cols = [
        c for c in df.columns
        if pd.api.types.is_numeric_dtype(df[c]) and not pd.api.types.is_bool_dtype(df[c])
    ][:max_cols]

    if len(num_cols) < 2:
        return {"columns": num_cols, "matrix": [], "strong_pairs": []}

    corr = df[num_cols].corr(numeric_only=True).fillna(0.0).round(3)
    matrix = [[float(corr.loc[r, c]) for c in num_cols] for r in num_cols]
    pairs = []
    for i in range(len(num_cols)):
        for j in range(i + 1, len(num_cols)):
            r_val = float(corr.iloc[i, j])
            pairs.append({"col1": num_cols[i], "col2": num_cols[j], "r": r_val})
    pairs.sort(key=lambda item: abs(item["r"]), reverse=True)
    return {
        "columns": num_cols,
        "matrix": matrix,
        "strong_pairs": pairs[:10],
    }
