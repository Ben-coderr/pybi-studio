"""Chart specification and fast Plotly figure generation (34 chart types).

Guards against high-cardinality trace explosion and oversized scatter payloads
so every chart builds and renders rapidly on any dataset.
"""
from __future__ import annotations

import uuid
from dataclasses import asdict, dataclass, field
from typing import Any

import numpy as np
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go

from core.chart_catalog import CHART_CATALOG_MAP, CHART_TYPE_IDS

CHART_TYPES = CHART_TYPE_IDS
AGGREGATIONS = ["sum", "mean", "median", "min", "max", "count", "distinct"]

# Brand palette ("honest analyst"). Categorical order is fixed and was checked with a
# colour-vision validator (lightness band, chroma, colour-blind separation, 3:1 contrast)
# against the light card surface. The frontend swaps in the dark-mode steps.
PALETTE = [
    "#0a8f80",  # teal (brand signal)
    "#3563c9",  # blue
    "#a8457e",  # plum
    "#9a7b0a",  # ochre
    "#6d5bd0",  # violet
    "#4f7d2c",  # olive
]
PALETTE_DARK = ["#2bb3a1", "#6b93e8", "#d57aa9", "#b8952e", "#9a8cf0", "#7fae55"]
# Magnitude: one hue, light -> dark. Polarity: two poles around a neutral grey.
SEQUENTIAL_SCALE = [[0.0, "#eef6f4"], [0.5, "#4fb3a5"], [1.0, "#0b4f47"]]
DIVERGING_SCALE = [[0.0, "#b4553a"], [0.5, "#ebe8e1"], [1.0, "#2f6db5"]]
POSITIVE, NEGATIVE, NEUTRAL = "#0a8f80", "#b4553a", "#64748b"

MAX_COLOR_TRACES = len(PALETTE)  # beyond this, smaller groups fold into "Other" (colours never repeat)


def apply_dark_palette(fig: go.Figure) -> go.Figure:
    """Swap each light-mode brand colour for its dark-mode step (same hue, re-stepped)."""
    swap = {light.lower(): dark for light, dark in zip(PALETTE, PALETTE_DARK)}

    def recolor(value):
        if isinstance(value, str):
            return swap.get(value.lower(), value)
        if isinstance(value, (list, tuple)):
            return [recolor(v) for v in value]
        return value

    for trace in fig.data:
        for attr in ("marker", "line"):
            obj = getattr(trace, attr, None)
            if obj is not None and getattr(obj, "color", None) is not None:
                obj.color = recolor(obj.color)
    return fig
MAX_CATEGORY_BARS = 25
MAX_RAW_POINTS = 2500


@dataclass
class ChartSpec:
    chart_type: str
    title: str = ""
    x: str | None = None
    y: str | None = None
    color: str | None = None
    size: str | None = None
    aggregation: str | None = None
    sort_by: str | None = None
    top_n: int | None = None
    orientation: str = "v"
    barmode: str = "group"
    time_grain: str | None = None  # "D", "W", "M", "Q", "Y" — None picks automatically
    id: str = field(default_factory=lambda: str(uuid.uuid4())[:8])

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> ChartSpec:
        normalized = dict(data)
        if "aggregation" not in normalized and "agg" in normalized:
            normalized["aggregation"] = normalized["agg"]
        fields = cls.__dataclass_fields__
        return cls(**{k: v for k, v in normalized.items() if k in fields})


def _limit_color_cardinality(df: pd.DataFrame, color: str | None) -> tuple[pd.DataFrame, str | None]:
    """Prevent Plotly from generating hundreds of traces for ID/high-cardinality columns."""
    if not color or color not in df.columns:
        return df, None
    n_unique = df[color].nunique(dropna=True)
    if n_unique <= MAX_COLOR_TRACES:
        return df, color
    # If almost every row is unique (ID-like), drop color grouping cleanly
    if n_unique > max(50, int(len(df) * 0.6)):
        return df, None
    top_vals = set(df[color].value_counts(dropna=True).head(MAX_COLOR_TRACES - 1).index)
    out = df.copy()
    out[color] = out[color].astype(object).where(out[color].isin(top_vals), "Other")
    return out, color


MAX_TIME_POINTS = 60


def bucket_dates(s: pd.Series, max_points: int = MAX_TIME_POINTS, freq: str | None = None) -> pd.Series:
    """Group timestamps into day/week/month/quarter/year buckets so trends stay readable.

    One point per raw timestamp turns a 2-year daily dataset into ~700 noisy spikes;
    bucketing keeps at most ``max_points`` points.
    """
    if freq is None and s.nunique(dropna=True) <= max_points:
        return s
    tz = getattr(s.dt, "tz", None)
    naive = s.dt.tz_localize(None) if tz is not None else s
    if freq is None:
        span_days = max((naive.max() - naive.min()).days, 1)
        for freq, days in (("D", 1), ("W", 7), ("M", 30.4), ("Q", 91.3), ("Y", 365.25)):
            if span_days / days <= max_points:
                break
    out = naive.dt.floor("D") if freq == "D" else naive.dt.to_period(freq).dt.start_time
    return out.dt.tz_localize(tz) if tz is not None else out


def _aggregate_df(
    df: pd.DataFrame,
    x: str | None,
    y: str | None,
    color: str | None,
    aggregation: str,
    top_n: int | None = None,
    sort_by: str | None = None,
    default_limit: int | None = MAX_CATEGORY_BARS,
    time_grain: str | None = None,
) -> tuple[pd.DataFrame, str]:
    """Group by x (and color) and aggregate y, returning (grouped_df, val_col)."""
    if not x or x not in df.columns:
        return df, y or "count"

    if pd.api.types.is_datetime64_any_dtype(df[x]):
        df = df.copy()
        df[x] = bucket_dates(df[x], freq=time_grain)

    group_cols = [x]
    if color and color != x and color in df.columns:
        group_cols.append(color)

    agg_func = "nunique" if aggregation == "distinct" else aggregation
    if agg_func not in ("sum", "mean", "median", "min", "max", "count", "nunique"):
        agg_func = "sum"

    if not y or y not in df.columns or (agg_func == "count" and not pd.api.types.is_numeric_dtype(df[y])):
        grouped = df.groupby(group_cols, dropna=True).size().reset_index(name="count")
        val_col = "count"
    else:
        num_y = pd.to_numeric(df[y], errors="coerce")
        temp_df = df[group_cols].copy()
        temp_df["_y_numeric"] = num_y
        val_col = y if y not in group_cols else f"{y} ({agg_func})"
        grouped = (
            temp_df.groupby(group_cols, dropna=True)["_y_numeric"]
            .agg(agg_func)
            .reset_index(name=val_col)
        )

    is_dt = pd.api.types.is_datetime64_any_dtype(df[x])
    if sort_by == "y_desc" or (not sort_by and not is_dt and (top_n or default_limit)):
        grouped = grouped.sort_values(by=val_col, ascending=False)
    elif sort_by == "y_asc":
        grouped = grouped.sort_values(by=val_col, ascending=True)
    elif sort_by == "x_asc" or (not sort_by and is_dt):
        grouped = grouped.sort_values(by=x, ascending=True)
    elif sort_by == "x_desc":
        grouped = grouped.sort_values(by=x, ascending=False)

    cap = top_n if (top_n and top_n > 0) else (None if is_dt else default_limit)
    if cap and len(grouped) > cap:
        if len(group_cols) == 1:
            grouped = grouped.head(cap)
        else:
            top_x = (
                grouped.groupby(x)[val_col]
                .sum()
                .sort_values(ascending=False)
                .head(cap)
                .index
            )
            grouped = grouped[grouped[x].isin(top_x)]

    return grouped.reset_index(drop=True), val_col


def _empty_fig(title: str) -> go.Figure:
    fig = go.Figure()
    fig.update_layout(
        title=title,
        template="plotly_white",
        margin=dict(l=30, r=30, t=50, b=30),
    )
    return fig


def _extract_table_rows(plot_df: pd.DataFrame, limit: int = 50) -> list[dict[str, Any]]:
    if plot_df.empty:
        return []
    clean = plot_df.head(limit).copy()
    for col in clean.columns:
        if pd.api.types.is_datetime64_any_dtype(clean[col]):
            clean[col] = clean[col].astype(str)
        elif pd.api.types.is_float_dtype(clean[col]):
            clean[col] = clean[col].round(3)
    clean = clean.replace({np.nan: None, np.inf: None, -np.inf: None})
    return clean.to_dict(orient="records")


def _find_secondary_numeric(df: pd.DataFrame, x: str | None, y: str | None) -> str | None:
    for col in df.columns:
        if col != x and col != y and pd.api.types.is_numeric_dtype(df[col]) and not pd.api.types.is_bool_dtype(df[col]):
            return col
    return None


def build_chart_with_data(spec: ChartSpec, df: pd.DataFrame) -> tuple[go.Figure, list[dict[str, Any]]]:
    """Build an interactive Plotly figure and return underlying summarized rows."""
    if df.empty:
        return _empty_fig(spec.title or "No data available"), []

    c_type = spec.chart_type.lower().strip()
    meta = CHART_CATALOG_MAP.get(c_type, {})
    title = spec.title or meta.get("name") or f"{c_type.replace('_', ' ').title()} Chart"

    x = spec.x if spec.x in df.columns else None
    y = spec.y if spec.y in df.columns else None
    size = spec.size if spec.size in df.columns else None
    agg = (spec.aggregation or "sum").lower()
    if agg not in AGGREGATIONS:
        agg = "sum"

    work_df, color = _limit_color_cardinality(df, spec.color)

    # 1. Heatmap (correlation matrix or 2D pivot/crosstab)
    if c_type == "heatmap":
        if not x and not y:
            num_df = work_df.select_dtypes(include=[np.number])
            if num_df.empty or num_df.shape[1] < 2:
                return _empty_fig("Heatmap requires at least 2 numeric columns"), []
            corr = num_df.iloc[:, :15].corr().round(2)
            fig = px.imshow(corr, text_auto=True, color_continuous_scale=DIVERGING_SCALE, zmin=-1, zmax=1, title=title)
            fig.update_layout(template="plotly_white", margin=dict(l=40, r=40, t=50, b=40))
            corr_tbl = corr.reset_index().rename(columns={"index": "column"})
            return fig, _extract_table_rows(corr_tbl)
        if x and y and color:
            piv = work_df.pivot_table(index=y, columns=x, values=color, aggfunc=agg if agg != "distinct" else "nunique")
            piv = piv.iloc[:20, :20]
            fig = px.imshow(piv, text_auto=True, aspect="auto", title=title, color_continuous_scale=SEQUENTIAL_SCALE)
            fig.update_layout(template="plotly_white", margin=dict(l=40, r=40, t=50, b=40))
            return fig, _extract_table_rows(piv.reset_index())
        if x and y:
            ct = pd.crosstab(work_df[y].astype(str), work_df[x].astype(str)).iloc[:20, :20]
            fig = px.imshow(ct, text_auto=True, aspect="auto", title=title, color_continuous_scale=SEQUENTIAL_SCALE)
            fig.update_layout(template="plotly_white", margin=dict(l=40, r=40, t=50, b=40))
            return fig, _extract_table_rows(ct.reset_index())
        return _empty_fig("Select X and Y columns (or leave both empty for Correlation Matrix)"), []

    # Auto-pick sensible fallback column if only one axis provided for distribution charts
    if c_type in ("histogram", "frequency_polygon", "cumulative_ogive"):
        target_col = x or y
        if not target_col:
            return _empty_fig("Select a numeric column to inspect distribution"), []
        nums = pd.to_numeric(work_df[target_col], errors="coerce").dropna()
        if nums.empty:
            return _empty_fig(f"Column '{target_col}' has no numeric values"), []
        n_bins = min(20, max(5, int(round(np.sqrt(len(nums))))))
        counts, edges = np.histogram(nums, bins=n_bins)
        mids = [round(float((edges[i] + edges[i + 1]) / 2), 3) for i in range(len(counts))]
        labels = [f"{edges[i]:.2g} – {edges[i + 1]:.2g}" for i in range(len(counts))]
        tbl = pd.DataFrame({"bin": labels, "midpoint": mids, "count": counts.astype(int)})

        if c_type == "histogram":
            sample_vals = nums.sample(min(len(nums), MAX_RAW_POINTS * 2), random_state=42) if len(nums) > MAX_RAW_POINTS * 2 else nums
            fig = px.histogram(work_df.loc[sample_vals.index], x=target_col, color=color, title=title, color_discrete_sequence=PALETTE)
        elif c_type == "frequency_polygon":
            fig = go.Figure(
                go.Scatter(
                    x=mids,
                    y=counts,
                    mode="lines+markers",
                    fill="tozeroy",
                    line=dict(color=PALETTE[1], width=2.5),
                    name=target_col,
                )
            )
            fig.update_layout(title=title, xaxis_title=target_col, yaxis_title="Frequency")
        else:  # cumulative_ogive
            total_c = int(counts.sum()) or 1
            cum_pct = np.cumsum(counts) / total_c * 100.0
            tbl["cumulative_pct"] = cum_pct.round(2)
            fig = go.Figure(
                go.Scatter(
                    x=mids,
                    y=cum_pct.round(2),
                    mode="lines+markers",
                    fill="tozeroy",
                    line=dict(color=PALETTE[2], width=2.5),
                    name="Cumulative %",
                )
            )
            fig.update_layout(title=title, xaxis_title=target_col, yaxis_title="Cumulative %", yaxis_range=[0, 105])

        fig.update_layout(template="plotly_white", margin=dict(l=35, r=25, t=50, b=35))
        return fig, _extract_table_rows(tbl)

    if not x and not y:
        return _empty_fig("Please select axes to display chart"), []

    # 2. Raw / Distribution charts (box, violin, scatter, bubble, regression_scatter)
    if c_type in ("box", "violin"):
        plot_df = work_df if len(work_df) <= MAX_RAW_POINTS else work_df.sample(MAX_RAW_POINTS, random_state=42)
        if x and x in plot_df.columns and plot_df[x].nunique() > MAX_CATEGORY_BARS:
            top_cats = plot_df[x].value_counts().head(MAX_CATEGORY_BARS).index
            plot_df = plot_df[plot_df[x].isin(top_cats)]
        if c_type == "box":
            fig = px.box(plot_df, x=x, y=y, color=color, title=title, color_discrete_sequence=PALETTE)
        else:
            fig = px.violin(plot_df, x=x, y=y, color=color, box=True, title=title, color_discrete_sequence=PALETTE)
        fig.update_layout(template="plotly_white", margin=dict(l=35, r=25, t=50, b=35))
        summary_cols = [c for c in [x, y, color] if c]
        return fig, _extract_table_rows(plot_df[summary_cols])

    if c_type in ("scatter", "bubble", "regression_scatter"):
        if not x or not y:
            return _empty_fig("Scatter / Bubble charts require both X and Y columns"), []
        plot_df = work_df.dropna(subset=[x, y]).copy()
        if len(plot_df) > MAX_RAW_POINTS:
            plot_df = plot_df.sample(MAX_RAW_POINTS, random_state=42)

        size_col = size
        if c_type == "bubble" and not size_col:
            size_col = _find_secondary_numeric(plot_df, x, y)
        if size_col and size_col in plot_df.columns:
            plot_df["_size_pos"] = pd.to_numeric(plot_df[size_col], errors="coerce").abs().fillna(1.0)
            size_arg = "_size_pos"
        else:
            size_arg = None

        fig = px.scatter(
            plot_df,
            x=x,
            y=y,
            color=color,
            size=size_arg,
            title=title,
            color_discrete_sequence=PALETTE,
            opacity=0.82,
        )

        if c_type == "regression_scatter":
            x_num = pd.to_numeric(plot_df[x], errors="coerce")
            y_num = pd.to_numeric(plot_df[y], errors="coerce")
            valid = x_num.notna() & y_num.notna()
            if valid.sum() >= 2:
                xv = x_num[valid].to_numpy(dtype=float)
                yv = y_num[valid].to_numpy(dtype=float)
                slope, intercept = np.polyfit(xv, yv, 1)
                x_line = np.array([xv.min(), xv.max()])
                y_line = slope * x_line + intercept
                ss_res = float(np.sum((yv - (slope * xv + intercept)) ** 2))
                ss_tot = float(np.sum((yv - np.mean(yv)) ** 2)) or 1.0
                r2 = 1.0 - (ss_res / ss_tot)
                fig.add_trace(
                    go.Scatter(
                        x=x_line,
                        y=y_line,
                        mode="lines",
                        name=f"OLS Fit (R²={r2:.3f})",
                        line=dict(color=NEUTRAL, width=2, dash="dash"),
                    )
                )

        fig.update_layout(template="plotly_white", margin=dict(l=35, r=25, t=50, b=35))
        table_cols = [c for c in [x, y, color, size_col] if c]
        return fig, _extract_table_rows(plot_df[table_cols])

    # 3. Aggregated Category / Temporal Charts
    if not x and y:
        x = y
        y = None

    agg_df, val_col = _aggregate_df(
        df=work_df,
        x=x,
        y=y,
        color=color,
        aggregation=agg,
        top_n=spec.top_n,
        sort_by=spec.sort_by,
        default_limit=None if c_type in ("line", "area", "stepped_line", "multi_line", "stacked_area") else MAX_CATEGORY_BARS,
        time_grain=spec.time_grain,
    )

    if agg_df.empty:
        return _empty_fig(title), []

    # Helper for secondary series when user didn't choose a color column
    def _ensure_multi_series() -> tuple[pd.DataFrame, str | None, str | None]:
        if color and color in agg_df.columns:
            return agg_df, color, None
        alt_num = _find_secondary_numeric(work_df, x, y)
        if alt_num:
            alt_df, alt_val = _aggregate_df(
                df=work_df, x=x, y=alt_num, color=None, aggregation=agg, top_n=spec.top_n, sort_by=spec.sort_by
            )
            merged = pd.merge(agg_df[[x, val_col]], alt_df[[x, alt_val]], on=x, how="left", suffixes=("", "_alt"))
            alt_col_name = alt_val if alt_val != val_col else f"{alt_val}_alt"
            return merged, None, alt_col_name
        return agg_df, None, None

    if c_type == "bar":
        fig = px.bar(
            agg_df,
            x=x if spec.orientation != "h" else val_col,
            y=val_col if spec.orientation != "h" else x,
            color=color,
            orientation=spec.orientation,
            barmode=spec.barmode,
            title=title,
            color_discrete_sequence=PALETTE,
        )
    elif c_type == "horizontal_bar":
        sorted_df = agg_df.sort_values(by=val_col, ascending=True)
        fig = px.bar(
            sorted_df,
            x=val_col,
            y=x,
            color=color,
            orientation="h",
            barmode=spec.barmode,
            title=title,
            color_discrete_sequence=PALETTE,
        )
    elif c_type in ("grouped_bar", "stacked_bar", "percent_stacked_bar"):
        bmode = "stack" if c_type in ("stacked_bar", "percent_stacked_bar") else "group"
        mdf, grp_col, alt_col = _ensure_multi_series()
        if grp_col:
            fig = px.bar(mdf, x=x, y=val_col, color=grp_col, barmode=bmode, title=title, color_discrete_sequence=PALETTE)
        elif alt_col:
            fig = go.Figure([
                go.Bar(name=val_col, x=mdf[x], y=mdf[val_col], marker_color=PALETTE[0]),
                go.Bar(name=alt_col, x=mdf[x], y=mdf[alt_col], marker_color=PALETTE[1]),
            ])
            fig.update_layout(barmode=bmode, title=title)
        else:
            fig = px.bar(mdf, x=x, y=val_col, title=title, color_discrete_sequence=PALETTE)
        if c_type == "percent_stacked_bar":
            fig.update_layout(barnorm="percent", yaxis_title="% Share")
        agg_df = mdf

    elif c_type == "diverging_bar":
        mean_val = float(agg_df[val_col].mean())
        div_df = agg_df.copy()
        div_df["deviation"] = (div_df[val_col] - mean_val).round(3)
        div_df = div_df.sort_values("deviation", ascending=True)
        colors = [POSITIVE if v >= 0 else NEGATIVE for v in div_df["deviation"]]
        fig = go.Figure(
            go.Bar(
                x=div_df["deviation"],
                y=div_df[x],
                orientation="h",
                marker_color=colors,
                name=f"Deviation from mean ({mean_val:.2f})",
            )
        )
        fig.update_layout(title=f"{title} (Baseline Mean: {mean_val:.2f})", xaxis_title="Deviation")
        agg_df = div_df

    elif c_type == "lollipop":
        fig = go.Figure()
        for xi, yi in zip(agg_df[x], agg_df[val_col]):
            fig.add_shape(type="line", x0=xi, y0=0, x1=xi, y1=yi, line=dict(color="#94a3b8", width=2))
        fig.add_trace(
            go.Scatter(
                x=agg_df[x],
                y=agg_df[val_col],
                mode="markers",
                marker=dict(size=12, color=PALETTE[0], line=dict(width=2, color="#ffffff")),
                name=val_col,
            )
        )
        fig.update_layout(title=title, xaxis_title=x, yaxis_title=val_col)

    elif c_type == "bullet":
        mdf, _, alt_col = _ensure_multi_series()
        targets = mdf[alt_col] if alt_col else (mdf[val_col] * 1.15).round(2)
        fig = go.Figure([
            go.Bar(
                name="Target Benchmark",
                y=mdf[x],
                x=targets,
                orientation="h",
                marker_color="rgba(148, 163, 184, 0.28)",
                width=0.72,
            ),
            go.Bar(
                name="Actual",
                y=mdf[x],
                x=mdf[val_col],
                orientation="h",
                marker_color=PALETTE[0],
                width=0.38,
            ),
        ])
        fig.update_layout(barmode="overlay", title=title)
        agg_df = mdf

    elif c_type == "error_bar_range":
        if not y or y not in work_df.columns:
            return _empty_fig("Min-Max Range requires a numeric Y column"), []
        num_y = pd.to_numeric(work_df[y], errors="coerce")
        temp = pd.DataFrame({x: work_df[x], y: num_y}).dropna()
        stats = temp.groupby(x)[y].agg(["min", "mean", "max"]).reset_index().head(MAX_CATEGORY_BARS)
        fig = go.Figure([
            go.Scatter(
                x=stats[x],
                y=stats["mean"],
                error_y=dict(
                    type="data",
                    symmetric=False,
                    array=(stats["max"] - stats["mean"]).tolist(),
                    arrayminus=(stats["mean"] - stats["min"]).tolist(),
                    color=PALETTE[1],
                ),
                mode="lines+markers",
                line=dict(color=PALETTE[0], width=2.5),
                marker=dict(size=8, color=PALETTE[4]),
                name=f"Mean & Min–Max ({y})",
            )
        ])
        fig.update_layout(title=title, xaxis_title=x, yaxis_title=y)
        agg_df = stats

    elif c_type == "line":
        fig = px.line(agg_df, x=x, y=val_col, color=color, markers=True, title=title, color_discrete_sequence=PALETTE)

    elif c_type == "multi_line":
        mdf, grp_col, alt_col = _ensure_multi_series()
        if grp_col:
            fig = px.line(mdf, x=x, y=val_col, color=grp_col, markers=True, title=title, color_discrete_sequence=PALETTE)
        elif alt_col:
            fig = go.Figure([
                go.Scatter(x=mdf[x], y=mdf[val_col], mode="lines+markers", name=val_col, line=dict(color=PALETTE[0], width=2.5)),
                go.Scatter(x=mdf[x], y=mdf[alt_col], mode="lines+markers", name=alt_col, line=dict(color=PALETTE[2], width=2.5, dash="dash")),
            ])
            fig.update_layout(title=title)
        else:
            fig = px.line(mdf, x=x, y=val_col, markers=True, title=title, color_discrete_sequence=PALETTE)
        agg_df = mdf

    elif c_type == "area":
        fig = px.area(agg_df, x=x, y=val_col, color=color, title=title, color_discrete_sequence=PALETTE)

    elif c_type == "stacked_area":
        mdf, grp_col, alt_col = _ensure_multi_series()
        if grp_col:
            fig = px.area(mdf, x=x, y=val_col, color=grp_col, title=title, color_discrete_sequence=PALETTE)
        elif alt_col:
            fig = go.Figure([
                go.Scatter(x=mdf[x], y=mdf[val_col], stackgroup="one", name=val_col, line=dict(color=PALETTE[0])),
                go.Scatter(x=mdf[x], y=mdf[alt_col], stackgroup="one", name=alt_col, line=dict(color=PALETTE[1])),
            ])
            fig.update_layout(title=title)
        else:
            fig = px.area(mdf, x=x, y=val_col, title=title, color_discrete_sequence=PALETTE)
        agg_df = mdf

    elif c_type == "stepped_line":
        fig = px.line(agg_df, x=x, y=val_col, color=color, title=title, line_shape="hv", color_discrete_sequence=PALETTE)

    elif c_type in ("pie", "donut", "semi_donut"):
        hole = 0.52 if c_type in ("donut", "semi_donut") else 0.0
        pie_df = agg_df.head(10).copy()
        pie_df[val_col] = pie_df[val_col].abs()
        fig = px.pie(pie_df, names=x, values=val_col, hole=hole, title=title, color_discrete_sequence=PALETTE)
        if c_type == "semi_donut":
            fig.update_traces(rotation=270, direction="clockwise", textinfo="label+percent")
        agg_df = pie_df

    elif c_type == "polar_area":
        polar_df = agg_df.head(12).copy()
        fig = px.bar_polar(
            polar_df,
            r=val_col,
            theta=x,
            color=x,
            title=title,
            color_discrete_sequence=PALETTE,
        )
        agg_df = polar_df

    elif c_type == "radar":
        radar_df = agg_df.head(12).copy()
        r_vals = radar_df[val_col].tolist()
        theta_vals = radar_df[x].astype(str).tolist()
        if r_vals:
            r_vals.append(r_vals[0])
            theta_vals.append(theta_vals[0])
        fig = go.Figure(
            go.Scatterpolar(
                r=r_vals,
                theta=theta_vals,
                fill="toself",
                line=dict(color=PALETTE[0], width=2.5),
                name=val_col,
            )
        )
        fig.update_layout(title=title, polar=dict(radialaxis=dict(visible=True)))
        agg_df = radar_df

    elif c_type == "treemap":
        path_cols = [c for c in [color, x] if c]
        tree_df = agg_df[agg_df[val_col] > 0].copy() if (agg_df[val_col] > 0).any() else agg_df.copy()
        tree_df[val_col] = tree_df[val_col].abs()
        fig = px.treemap(tree_df, path=path_cols, values=val_col, title=title, color_discrete_sequence=PALETTE)

    elif c_type == "sunburst":
        path_cols = [c for c in [color, x] if c]
        sun_df = agg_df[agg_df[val_col] > 0].copy() if (agg_df[val_col] > 0).any() else agg_df.copy()
        sun_df[val_col] = sun_df[val_col].abs()
        fig = px.sunburst(sun_df, path=path_cols, values=val_col, title=title, color_discrete_sequence=PALETTE)

    elif c_type == "pareto":
        p_df = agg_df.sort_values(val_col, ascending=False).head(15).copy()
        total_v = float(p_df[val_col].abs().sum()) or 1.0
        p_df["cumulative_pct"] = (p_df[val_col].abs().cumsum() / total_v * 100.0).round(2)
        fig = go.Figure([
            go.Bar(x=p_df[x], y=p_df[val_col], name=val_col, marker_color=PALETTE[0], yaxis="y"),
            go.Scatter(
                x=p_df[x],
                y=p_df["cumulative_pct"],
                name="Cumulative %",
                mode="lines+markers",
                line=dict(color=PALETTE[3], width=2.5),
                yaxis="y2",
            ),
        ])
        fig.update_layout(
            title=title,
            yaxis=dict(title=val_col),
            yaxis2=dict(title="Cumulative %", overlaying="y", side="right", range=[0, 105]),
        )
        agg_df = p_df

    elif c_type == "waterfall":
        w_df = agg_df.head(14).copy()
        labels = w_df[x].astype(str).tolist() + ["Total"]
        vals = w_df[val_col].round(2).tolist()
        measures = ["relative"] * len(vals) + ["total"]
        vals.append(round(sum(vals), 2))
        fig = go.Figure(
            go.Waterfall(
                name=val_col,
                orientation="v",
                measure=measures,
                x=labels,
                y=vals,
                increasing=dict(marker=dict(color=POSITIVE)),
                decreasing=dict(marker=dict(color=NEGATIVE)),
                totals=dict(marker=dict(color=NEUTRAL)),
            )
        )
        fig.update_layout(title=title)
        agg_df = w_df

    elif c_type == "funnel":
        f_df = agg_df.sort_values(val_col, ascending=False).head(12).copy()
        fig = px.funnel(f_df, x=val_col, y=x, title=title, color_discrete_sequence=PALETTE)
        agg_df = f_df

    elif c_type == "combo":
        c_df = agg_df.copy()
        c_df["rolling_avg"] = c_df[val_col].rolling(window=3, min_periods=1).mean().round(3)
        fig = go.Figure([
            go.Bar(x=c_df[x], y=c_df[val_col], name=val_col, marker_color=PALETTE[0]),
            go.Scatter(
                x=c_df[x],
                y=c_df["rolling_avg"],
                name="Rolling Average (3)",
                mode="lines+markers",
                line=dict(color=PALETTE[2], width=2.5),
            ),
        ])
        fig.update_layout(title=title)
        agg_df = c_df

    else:
        fig = px.bar(agg_df, x=x, y=val_col, color=color, title=title, color_discrete_sequence=PALETTE)

    fig.update_layout(
        template="plotly_white",
        margin=dict(l=35, r=30, t=50, b=35),
        legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="right", x=1),
    )
    return fig, _extract_table_rows(agg_df)


def build_chart(spec: ChartSpec, df: pd.DataFrame) -> go.Figure:
    """Build an interactive Plotly figure from a ChartSpec."""
    fig, _ = build_chart_with_data(spec, df)
    return fig
