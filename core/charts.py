"""Chart specification and Plotly figure generation.

Provides a declarative ChartSpec dataclass and build_chart() function supporting:
bar, line, area, scatter, histogram, box, pie, donut, heatmap, treemap, and map.

Pure Python logic: no Streamlit imports -> fully unit-testable.
"""
from __future__ import annotations

import uuid
from dataclasses import asdict, dataclass, field
from typing import Any

import numpy as np
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go

CHART_TYPES = [
    "bar",
    "line",
    "area",
    "scatter",
    "histogram",
    "box",
    "pie",
    "donut",
    "heatmap",
    "treemap",
]
AGGREGATIONS = ["sum", "mean", "median", "min", "max", "count", "distinct"]


@dataclass
class ChartSpec:
    chart_type: str  # from CHART_TYPES
    title: str = ""
    x: str | None = None
    y: str | None = None
    color: str | None = None
    size: str | None = None
    aggregation: str | None = None  # from AGGREGATIONS
    sort_by: str | None = None  # "x_asc", "x_desc", "y_asc", "y_desc"
    top_n: int | None = None  # e.g. 10
    orientation: str = "v"  # "v" or "h"
    barmode: str = "group"  # "group" or "stack"
    id: str = field(default_factory=lambda: str(uuid.uuid4())[:8])

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ChartSpec:
        fields = cls.__dataclass_fields__
        return cls(**{k: v for k, v in data.items() if k in fields})


def _aggregate_df(
    df: pd.DataFrame,
    x: str | None,
    y: str | None,
    color: str | None,
    aggregation: str,
    top_n: int | None = None,
    sort_by: str | None = None,
) -> pd.DataFrame:
    """Group by x (and color) and aggregate y."""
    if not x:
        return df

    group_cols = [x]
    if color and color != x and color in df.columns:
        group_cols.append(color)

    agg_func = "nunique" if aggregation == "distinct" else aggregation
    if not y:
        # Count rows per group
        grouped = df.groupby(group_cols, dropna=True).size().reset_index(name="count")
        val_col = "count"
    else:
        num_y = pd.to_numeric(df[y], errors="coerce")
        temp_df = df.copy()
        temp_df["_y_numeric"] = num_y
        grouped = (
            temp_df.groupby(group_cols, dropna=True)["_y_numeric"]
            .agg(agg_func)
            .reset_index(name=y)
        )
        val_col = y

    # Sorting
    if sort_by == "y_desc" or (top_n and not sort_by):
        grouped = grouped.sort_values(by=val_col, ascending=False)
    elif sort_by == "y_asc":
        grouped = grouped.sort_values(by=val_col, ascending=True)
    elif sort_by == "x_asc":
        grouped = grouped.sort_values(by=x, ascending=True)
    elif sort_by == "x_desc":
        grouped = grouped.sort_values(by=x, ascending=False)

    if top_n and top_n > 0:
        if len(group_cols) == 1:
            grouped = grouped.head(top_n)
        else:
            top_x = (
                grouped.groupby(x)[val_col]
                .sum()
                .sort_values(ascending=False)
                .head(top_n)
                .index
            )
            grouped = grouped[grouped[x].isin(top_x)]

    return grouped.reset_index(drop=True)


def build_chart(spec: ChartSpec, df: pd.DataFrame) -> go.Figure:
    """Build an interactive Plotly figure from a ChartSpec."""
    if df.empty:
        fig = go.Figure()
        fig.update_layout(title=spec.title or "No data available", template="plotly_white")
        return fig

    c_type = spec.chart_type
    title = spec.title or f"{c_type.title()} Chart"

    # 1. Heatmap special case (correlation matrix or cross-tab)
    if c_type == "heatmap":
        if not spec.x and not spec.y:
            # Correlation matrix of numeric columns
            num_df = df.select_dtypes(include=[np.number])
            if num_df.empty or num_df.shape[1] < 2:
                fig = go.Figure()
                fig.update_layout(title="Heatmap requires >= 2 numeric columns", template="plotly_white")
                return fig
            corr = num_df.corr().round(2)
            fig = px.imshow(corr, text_auto=True, color_continuous_scale="RdBu_r", zmin=-1, zmax=1, title=title)
            fig.update_layout(template="plotly_white", margin=dict(l=40, r=40, t=50, b=40))
            return fig
        elif spec.x and spec.y and spec.color:
            # Cross-tab pivot table with aggregated metric
            piv = df.pivot_table(
                index=spec.y,
                columns=spec.x,
                values=spec.color,
                aggfunc=spec.aggregation or "mean",
            )
            fig = px.imshow(piv, text_auto=True, aspect="auto", title=title)
            fig.update_layout(template="plotly_white", margin=dict(l=40, r=40, t=50, b=40))
            return fig
        elif spec.x and spec.y:
            # 2D frequency cross-tab
            ct = pd.crosstab(df[spec.y], df[spec.x])
            fig = px.imshow(ct, text_auto=True, aspect="auto", title=title)
            fig.update_layout(template="plotly_white", margin=dict(l=40, r=40, t=50, b=40))
            return fig

    # 2. Axis validation and defaults
    x = spec.x if spec.x in df.columns else None
    y = spec.y if spec.y in df.columns else None
    color = spec.color if spec.color in df.columns else None
    size = spec.size if spec.size in df.columns else None

    # When no primary axis is chosen
    if not x and not y:
        fig = go.Figure()
        fig.update_layout(
            title=title or "Please select axes to display chart",
            template="plotly_white",
        )
        return fig

    plot_df = df.copy()

    # If only x is selected for Bar / Pie / Donut, compute frequency counts
    if x and not y and c_type in ("bar", "pie", "donut"):
        group_cols = [x]
        if color and color != x and color in plot_df.columns:
            group_cols.append(color)
        counts = plot_df.groupby(group_cols, dropna=True).size().reset_index(name="count")
        plot_df = counts
        y = "count"

    # Aggregation for Bar, Line, Area, Pie, Donut, Treemap
    elif spec.aggregation and x:
        plot_df = _aggregate_df(
            df=plot_df,
            x=x,
            y=y,
            color=color,
            aggregation=spec.aggregation,
            top_n=spec.top_n,
            sort_by=spec.sort_by,
        )
        if not y:
            y = "count"

    # Ensure color and size actually exist in plot_df
    if color and color not in plot_df.columns:
        color = None
    if size and size not in plot_df.columns:
        size = None

    # 3. Chart generation by type
    if c_type == "bar":
        fig = px.bar(
            plot_df,
            x=x,
            y=y,
            color=color,
            orientation=spec.orientation,
            barmode=spec.barmode,
            title=title,
        )
    elif c_type == "line":
        fig = px.line(
            plot_df,
            x=x,
            y=y,
            color=color,
            markers=True,
            title=title,
        )
    elif c_type == "area":
        fig = px.area(
            plot_df,
            x=x,
            y=y,
            color=color,
            title=title,
        )
    elif c_type == "scatter":
        fig = px.scatter(
            plot_df,
            x=x,
            y=y,
            color=color,
            size=size,
            title=title,
        )
    elif c_type == "histogram":
        fig = px.histogram(
            plot_df,
            x=x,
            color=color,
            title=title,
        )
    elif c_type == "box":
        fig = px.box(
            plot_df,
            x=x,
            y=y,
            color=color,
            title=title,
        )
    elif c_type in ("pie", "donut"):
        hole_size = 0.45 if c_type == "donut" else 0.0
        fig = px.pie(
            plot_df,
            names=x,
            values=y,
            hole=hole_size,
            title=title,
        )
    elif c_type == "treemap":
        path_cols = [c for c in [color, x] if c]
        fig = px.treemap(
            plot_df,
            path=path_cols,
            values=y,
            title=title,
        )
    else:
        fig = px.scatter(plot_df, x=x, y=y, title=title)

    fig.update_layout(
        template="plotly_white",
        margin=dict(l=30, r=30, t=50, b=30),
        legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="right", x=1),
    )
    return fig
