"""Key Performance Indicator (KPI) specification and computation.

Computes single-metric indicators (sum, mean, median, min, max, count, distinct)
with flexible formatting (currency, percent, integers, prefixes/suffixes).

Pure Python logic: no Streamlit imports -> fully unit-testable.
"""
from __future__ import annotations

import uuid
from dataclasses import asdict, dataclass, field
from typing import Any

import pandas as pd


@dataclass
class KPISpec:
    title: str
    column: str
    agg: str = "sum"  # "sum", "mean", "median", "min", "max", "count", "distinct"
    format_str: str = "number"  # "number", "currency", "percent", "integer"
    prefix: str = ""
    suffix: str = ""
    id: str = field(default_factory=lambda: str(uuid.uuid4())[:8])

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> KPISpec:
        fields = cls.__dataclass_fields__
        return cls(**{k: v for k, v in data.items() if k in fields})


@dataclass
class KPIResult:
    title: str
    value: float | int
    formatted_value: str
    agg: str


def compute_kpi(spec: KPISpec, df: pd.DataFrame) -> KPIResult:
    """Compute KPI result from spec and DataFrame."""
    title = spec.title or f"{spec.agg.title()} of {spec.column}"

    if df.empty or spec.column not in df.columns:
        return KPIResult(title=title, value=0, formatted_value="—", agg=spec.agg)

    s = df[spec.column]
    agg = spec.agg.lower()

    if agg == "count":
        val: float | int = int(s.notna().sum())
    elif agg == "distinct":
        val = int(s.nunique(dropna=True))
    else:
        num_s = pd.to_numeric(s, errors="coerce").dropna()
        if num_s.empty:
            return KPIResult(title=title, value=0, formatted_value="—", agg=spec.agg)

        if agg == "sum":
            val = float(num_s.sum())
        elif agg == "mean":
            val = float(num_s.mean())
        elif agg == "median":
            val = float(num_s.median())
        elif agg == "min":
            val = float(num_s.min())
        elif agg == "max":
            val = float(num_s.max())
        else:
            val = float(num_s.sum())

    # Formatting
    p = spec.prefix
    sf = spec.suffix
    f_type = spec.format_str.lower()

    if f_type == "currency":
        formatted = f"{p}{val:,.2f}{sf}"
    elif f_type == "percent":
        formatted = f"{p}{val:.1f}%{sf}"
    elif f_type == "integer":
        formatted = f"{p}{int(round(val)):,}{sf}"
    else:  # number
        if isinstance(val, int) or val.is_integer():
            formatted = f"{p}{int(val):,}{sf}"
        else:
            formatted = f"{p}{val:,.2f}{sf}"

    return KPIResult(
        title=title,
        value=val,
        formatted_value=formatted,
        agg=spec.agg,
    )
