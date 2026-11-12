"""Global dashboard filtering engine.

Provides FilterSpec dataclass and apply_filters() function to slice
DataFrames across categorical, numeric, and date dimensions.

Pure Python logic: no Streamlit imports -> fully unit-testable.
"""
from __future__ import annotations

import uuid
from dataclasses import asdict, dataclass, field
from typing import Any

import pandas as pd


@dataclass
class FilterSpec:
    column: str
    filter_type: str  # "categorical_multiselect", "numeric_range", "date_range"
    value: Any  # list of strings for multiselect, tuple/list of 2 numbers/dates for ranges
    id: str = field(default_factory=lambda: str(uuid.uuid4())[:8])

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> FilterSpec:
        fields = cls.__dataclass_fields__
        return cls(**{k: v for k, v in data.items() if k in fields})


def apply_filters(df: pd.DataFrame, filters: list[FilterSpec]) -> pd.DataFrame:
    """Apply all filter specifications conjunctively (AND) to df."""
    if df.empty or not filters:
        return df

    filtered = df.copy()

    for f in filters:
        col = f.column
        if col not in filtered.columns or f.value is None:
            continue

        s = filtered[col]

        if f.filter_type == "categorical_multiselect":
            selected = list(f.value)
            if selected:  # Only filter if a selection was made
                filtered = filtered[s.astype("string").isin([str(v) for v in selected])]

        elif f.filter_type == "numeric_range":
            if isinstance(f.value, (list, tuple)) and len(f.value) == 2:
                low, high = f.value
                num_s = pd.to_numeric(s, errors="coerce")
                mask = pd.Series(True, index=filtered.index)
                if low is not None:
                    mask &= num_s >= float(low)
                if high is not None:
                    mask &= num_s <= float(high)
                filtered = filtered[mask]

        elif f.filter_type == "date_range":
            if isinstance(f.value, (list, tuple)) and len(f.value) == 2:
                d_start, d_end = f.value
                dt_s = pd.to_datetime(s, errors="coerce")
                mask = pd.Series(True, index=filtered.index)
                if d_start is not None:
                    mask &= dt_s >= pd.to_datetime(d_start)
                if d_end is not None:
                    mask &= dt_s <= pd.to_datetime(d_end)
                filtered = filtered[mask]

    return filtered.reset_index(drop=True)
