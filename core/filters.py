"""Global dashboard filtering engine supporting categorical, range, and comparison filters."""
from __future__ import annotations

import uuid
from dataclasses import asdict, dataclass, field
from typing import Any

import pandas as pd


@dataclass
class FilterSpec:
    column: str
    filter_type: str  # categorical_multiselect, numeric_range, date_range, equals, not_equals, contains, greater_than, less_than
    value: Any
    id: str = field(default_factory=lambda: str(uuid.uuid4())[:8])

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> FilterSpec:
        fields = cls.__dataclass_fields__
        return cls(**{k: v for k, v in data.items() if k in fields})


class FilterError(ValueError):
    """Raised when a filter value cannot be interpreted for its column."""


def _num(value: Any, column: str) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        raise FilterError(f"'{value}' is not a number (filter on '{column}')") from None


def _ts(value: Any, like: pd.Series, column: str) -> pd.Timestamp:
    try:
        ts = pd.Timestamp(value)
    except (TypeError, ValueError):
        raise FilterError(f"'{value}' is not a date (filter on '{column}')") from None
    tz = getattr(like.dt, "tz", None)
    if tz is not None and ts.tzinfo is None:
        ts = ts.tz_localize(tz)
    elif tz is None and ts.tzinfo is not None:
        ts = ts.tz_convert(None)
    return ts


def validate_filters(df: pd.DataFrame, filters: list[FilterSpec]) -> None:
    """Raise FilterError if any filter is malformed for df (column, type or value)."""
    for f in filters:
        if f.column not in df.columns:
            raise FilterError(f"Column '{f.column}' does not exist")
        apply_filters(df.head(50), [f])


def apply_filters(df: pd.DataFrame, filters: list[FilterSpec]) -> pd.DataFrame:
    """Apply all FilterSpecs conjunctively (AND) to df."""
    if df.empty or not filters:
        return df

    filtered = df.copy()

    for f in filters:
        col = f.column
        if col not in filtered.columns or f.value is None:
            continue

        s = filtered[col]
        ft = f.filter_type

        if ft == "categorical_multiselect":
            selected = list(f.value) if isinstance(f.value, (list, tuple, set)) else [f.value]
            if selected:
                filtered = filtered[s.astype("string").isin([str(v) for v in selected])]

        elif ft == "numeric_range":
            if isinstance(f.value, (list, tuple)) and len(f.value) == 2:
                low, high = f.value
                num_s = pd.to_numeric(s, errors="coerce")
                mask = pd.Series(True, index=filtered.index)
                if low is not None and low != "":
                    mask &= num_s >= _num(low, col)
                if high is not None and high != "":
                    mask &= num_s <= _num(high, col)
                filtered = filtered[mask]

        elif ft == "date_range":
            if isinstance(f.value, (list, tuple)) and len(f.value) == 2:
                d_start, d_end = f.value
                dt_s = s if pd.api.types.is_datetime64_any_dtype(s) else pd.to_datetime(s, errors="coerce")
                mask = pd.Series(True, index=filtered.index)
                if d_start:
                    mask &= dt_s >= _ts(d_start, dt_s, col)
                if d_end:
                    mask &= dt_s <= _ts(d_end, dt_s, col)
                filtered = filtered[mask]

        elif ft in ("equals", "=="):
            if pd.api.types.is_numeric_dtype(s):
                try:
                    filtered = filtered[pd.to_numeric(s, errors="coerce") == float(f.value)]
                    continue
                except (TypeError, ValueError):
                    pass
            filtered = filtered[s.astype("string") == str(f.value)]

        elif ft in ("not_equals", "!="):
            if pd.api.types.is_numeric_dtype(s):
                try:
                    filtered = filtered[pd.to_numeric(s, errors="coerce") != float(f.value)]
                    continue
                except (TypeError, ValueError):
                    pass
            filtered = filtered[s.astype("string") != str(f.value)]

        elif ft == "contains":
            filtered = filtered[s.astype("string").str.contains(str(f.value), case=False, na=False).fillna(False)]

        elif ft in ("greater_than", ">"):
            filtered = filtered[pd.to_numeric(s, errors="coerce") > _num(f.value, col)]

        elif ft in ("less_than", "<"):
            filtered = filtered[pd.to_numeric(s, errors="coerce") < _num(f.value, col)]

    return filtered.reset_index(drop=True)
