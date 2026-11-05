"""Understand what each column *means*, not just how pandas stored it.

pandas only knows storage types (int64, float64, str...). A non-programmer
thinks in meanings: a number, a category, a date, yes/no, an identifier, free
text. Every later feature relies on these "semantic types": the chart
recommender, filters, KPIs, insights and ML feature selection.

Pipeline:  raw DataFrame --infer_semantic_type()--> types (user can override)
                         --apply_types()-----------> typed DataFrame
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from enum import StrEnum

import pandas as pd


class SemType(StrEnum):
    NUMERIC = "numeric"
    CATEGORICAL = "categorical"
    DATETIME = "datetime"
    BOOLEAN = "boolean"
    ID = "id"
    TEXT = "text"


# Words accepted as yes/no values (lower-case), English and French.
TRUE_TOKENS = {"true", "yes", "y", "t", "1", "1.0", "oui", "vrai"}
FALSE_TOKENS = {"false", "no", "n", "f", "0", "0.0", "non", "faux"}

# Date formats tried in order; the first that parses >= 90% of values wins.
# Day-first formats come before month-first ones (European convention).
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

PARSE_THRESHOLD = 0.9  # share of non-missing values that must convert
MAX_CATEGORIES = 50  # above this many distinct values, short strings are text/id
LONG_TEXT_CHARS = 50  # average length above which strings are free text


@dataclass
class ColumnProfile:
    name: str
    dtype: str  # pandas storage type
    sem_type: SemType  # detected meaning
    n_missing: int
    pct_missing: float
    n_unique: int
    examples: list[str]
    date_format: str | None = None  # only for DATETIME detected from text


# --------------------------------------------------------------------------- #
# Conversion helpers (shared by detection and apply_types, so they always agree)
# --------------------------------------------------------------------------- #
def to_numeric_like(series: pd.Series) -> pd.Series:
    """Convert strings such as '1 200,50', '12%', ' 3.5 ' to numbers (NaN if impossible)."""
    if pd.api.types.is_numeric_dtype(series) and not pd.api.types.is_bool_dtype(series):
        return series
    text = series.astype("string").str.strip()
    text = text.str.replace(r"[\s %]", "", regex=True)
    # "1,5" -> "1.5" only when there is no dot (otherwise "1,200.50" is a thousands separator)
    has_dot = text.str.contains(".", regex=False).fillna(False)
    text = text.where(has_dot, text.str.replace(",", ".", regex=False))
    text = text.where(~has_dot, text.str.replace(",", "", regex=False))
    return pd.to_numeric(text, errors="coerce")


def to_boolean(series: pd.Series) -> pd.Series:
    """Map yes/no-like values to True/False (pandas nullable boolean)."""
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


# --------------------------------------------------------------------------- #
# Detection
# --------------------------------------------------------------------------- #
def _looks_boolean(values: pd.Series) -> bool:
    distinct = set(values.astype("string").str.strip().str.lower().unique())
    return len(distinct) == 2 and distinct <= (TRUE_TOKENS | FALSE_TOKENS) and bool(distinct & TRUE_TOKENS) and bool(distinct & FALSE_TOKENS)


def detect_date_format(values: pd.Series) -> str | None:
    """Return the first known format that parses most values, or None."""
    sample = values.astype("string").str.strip().head(500)
    if not sample.str.contains(r"\d", regex=True).all() or sample.str.len().min() < 6:
        return None
    for fmt in DATE_FORMATS:
        parsed = pd.to_datetime(sample, format=fmt, errors="coerce")
        if _share_converted(sample, parsed) >= PARSE_THRESHOLD:
            return fmt
    return None


def infer_semantic_type(series: pd.Series) -> tuple[SemType, str | None]:
    """Return (semantic type, date format if parsed from text). Rules are applied in order."""
    values = series.dropna()
    if values.empty:
        return SemType.TEXT, None
    n_unique = values.nunique()
    unique_ratio = n_unique / len(values)
    looks_like_id_name = bool(ID_NAME_PATTERN.search(str(series.name)))

    # 1. Native types pandas already recognised
    if pd.api.types.is_bool_dtype(series):
        return SemType.BOOLEAN, None
    if pd.api.types.is_datetime64_any_dtype(series):
        return SemType.DATETIME, None
    if pd.api.types.is_numeric_dtype(series):
        if _looks_boolean(values):  # 0/1 columns such as "failure"
            return SemType.BOOLEAN, None
        if looks_like_id_name and unique_ratio > 0.95:
            return SemType.ID, None
        return SemType.NUMERIC, None

    # 2. Text columns: try to find a more specific meaning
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
        return SemType.ID, None  # every value different and short: e.g. "ORD-00042"
    return SemType.TEXT, None


def profile_column(series: pd.Series) -> ColumnProfile:
    sem_type, date_format = infer_semantic_type(series)
    n_missing = int(series.isna().sum())
    examples = [str(v) for v in series.dropna().unique()[:3]]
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


# --------------------------------------------------------------------------- #
# Apply the (possibly user-edited) types
# --------------------------------------------------------------------------- #
def apply_types(
    df: pd.DataFrame,
    types: dict[str, SemType | str],
    date_formats: dict[str, str | None] | None = None,
) -> tuple[pd.DataFrame, dict[str, int]]:
    """Convert each column to its semantic type.

    Returns the converted DataFrame and, per column, how many values could not
    be converted and therefore became missing (so the UI can warn the user).
    """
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
        else:  # categorical / id / text are stored as text
            if pd.api.types.is_float_dtype(original) and (original.dropna() % 1 == 0).all():
                original = original.astype("Int64")  # avoid "12.0" labels
            converted = original.astype("string")
        lost = int(original.notna().sum() - converted.notna().sum())
        if lost > 0:
            failures[col] = lost
        out[col] = converted
    return out, failures


def profiles_to_frame(profiles: list[ColumnProfile]) -> pd.DataFrame:
    """Tabular view of the profiles (used by the UI and handy in notebooks)."""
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
