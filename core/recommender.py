"""Smart chart recommender engine.

Rule-based recommendation system that inspects 1 to 3 user-selected columns,
examines their semantic types (numeric, categorical, datetime, boolean, etc.)
and cardinalities, and produces ranked ChartSpec recommendations with scores
and plain-language justifications.

Pure Python logic: no Streamlit imports -> fully unit-testable.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import pandas as pd

from core.charts import ChartSpec
from core.profiler import ColumnProfile, SemType


@dataclass
class Recommendation:
    chart_type: str
    spec: ChartSpec
    score: int  # 0 to 100
    title: str
    reason_key: str
    reason_text: str


def _get_col_type(col: str, df: pd.DataFrame, prof_map: dict[str, ColumnProfile]) -> SemType:
    if col in prof_map:
        return prof_map[col].sem_type
    s = df[col]
    if pd.api.types.is_numeric_dtype(s):
        return SemType.NUMERIC
    if pd.api.types.is_datetime64_any_dtype(s):
        return SemType.DATETIME
    if pd.api.types.is_bool_dtype(s):
        return SemType.BOOLEAN
    return SemType.CATEGORICAL


def recommend_charts(
    selected_columns: list[str],
    df: pd.DataFrame,
    profiles: list[ColumnProfile] | None = None,
) -> list[Recommendation]:
    """Return ranked chart recommendations for 1, 2, or 3 selected columns."""
    valid_cols = [c for c in selected_columns if c in df.columns]
    if not valid_cols:
        # Default recommendation: Heatmap correlation matrix if numeric cols exist
        num_cols = df.select_dtypes(include=["number"]).columns.tolist()
        if len(num_cols) >= 2:
            return [
                Recommendation(
                    chart_type="heatmap",
                    spec=ChartSpec(chart_type="heatmap", title="Correlation Matrix"),
                    score=90,
                    title="Correlation Matrix",
                    reason_key="recommender.reason.corr_matrix",
                    reason_text="Overview of correlations across numeric columns in the dataset.",
                )
            ]
        return []

    prof_map = {p.name: p for p in (profiles or [])}
    types = [_get_col_type(c, df, prof_map) for c in valid_cols]
    col_type_pairs = list(zip(valid_cols, types))

    numerics = [c for c, t in col_type_pairs if t == SemType.NUMERIC]
    datetimes = [c for c, t in col_type_pairs if t == SemType.DATETIME]
    categoricals = [
        c for c, t in col_type_pairs if t in (SemType.CATEGORICAL, SemType.BOOLEAN, SemType.TEXT, SemType.ID)
    ]

    recs: list[Recommendation] = []

    # ----------------------------------------------------------------------- #
    # 1 COLUMN
    # ----------------------------------------------------------------------- #
    if len(valid_cols) == 1:
        col = valid_cols[0]
        t = types[0]

        if t == SemType.NUMERIC:
            recs.append(
                Recommendation(
                    chart_type="histogram",
                    spec=ChartSpec(chart_type="histogram", x=col, title=f"Distribution of {col}"),
                    score=95,
                    title=f"Histogram — Distribution of {col}",
                    reason_key="recommender.reason.1num_hist",
                    reason_text=f"Single numeric column: a histogram shows value frequency, spread, and skewness of {col}.",
                )
            )
            recs.append(
                Recommendation(
                    chart_type="box",
                    spec=ChartSpec(chart_type="box", y=col, title=f"Box Plot of {col}"),
                    score=85,
                    title=f"Box Plot — Quantiles & Outliers of {col}",
                    reason_key="recommender.reason.1num_box",
                    reason_text=f"A box plot highlights the median, quartiles, and extreme outlier values of {col}.",
                )
            )
        elif t in (SemType.CATEGORICAL, SemType.BOOLEAN, SemType.TEXT):
            n_unique = df[col].nunique(dropna=True)
            recs.append(
                Recommendation(
                    chart_type="bar",
                    spec=ChartSpec(
                        chart_type="bar",
                        x=col,
                        aggregation="count",
                        sort_by="y_desc",
                        top_n=15,
                        title=f"Frequency of {col}",
                    ),
                    score=95,
                    title=f"Bar Chart — Count of {col}",
                    reason_key="recommender.reason.1cat_bar",
                    reason_text=f"Categorical column: compares row counts across {col} categories.",
                )
            )
            if n_unique <= 7:
                recs.append(
                    Recommendation(
                        chart_type="donut",
                        spec=ChartSpec(chart_type="donut", x=col, aggregation="count", title=f"Share of {col}"),
                        score=88,
                        title=f"Donut Chart — Share of {col}",
                        reason_key="recommender.reason.1cat_donut",
                        reason_text=f"Few distinct categories ({n_unique}): a donut chart shows the proportional breakdown.",
                    )
                )
        elif t == SemType.DATETIME:
            recs.append(
                Recommendation(
                    chart_type="histogram",
                    spec=ChartSpec(chart_type="histogram", x=col, title=f"Timeline Distribution of {col}"),
                    score=85,
                    title=f"Histogram — Timeline Distribution of {col}",
                    reason_key="recommender.reason.1date_hist",
                    reason_text=f"Datetime column: displays event frequency across temporal periods.",
                )
            )

    # ----------------------------------------------------------------------- #
    # 2 COLUMNS
    # ----------------------------------------------------------------------- #
    elif len(valid_cols) == 2:
        # Datetime + Numeric -> Line, Area
        if datetimes and numerics:
            dt_col = datetimes[0]
            num_col = numerics[0]
            recs.append(
                Recommendation(
                    chart_type="line",
                    spec=ChartSpec(
                        chart_type="line",
                        x=dt_col,
                        y=num_col,
                        aggregation="mean",
                        sort_by="x_asc",
                        title=f"{num_col} Trend over Time ({dt_col})",
                    ),
                    score=98,
                    title=f"Line Chart — {num_col} Trend over Time",
                    reason_key="recommender.reason.date_num_line",
                    reason_text=f"Datetime + Numeric: a line chart shows the evolution and trajectory of {num_col} over {dt_col}.",
                )
            )
            recs.append(
                Recommendation(
                    chart_type="area",
                    spec=ChartSpec(
                        chart_type="area",
                        x=dt_col,
                        y=num_col,
                        aggregation="sum",
                        sort_by="x_asc",
                        title=f"Cumulative {num_col} over {dt_col}",
                    ),
                    score=85,
                    title=f"Area Chart — Cumulative {num_col}",
                    reason_key="recommender.reason.date_num_area",
                    reason_text=f"Displays cumulative volume and continuous change of {num_col} over {dt_col}.",
                )
            )

        # Categorical + Numeric -> Bar, Box, Donut
        elif categoricals and numerics:
            cat_col = categoricals[0]
            num_col = numerics[0]
            n_unique = df[cat_col].nunique(dropna=True)
            recs.append(
                Recommendation(
                    chart_type="bar",
                    spec=ChartSpec(
                        chart_type="bar",
                        x=cat_col,
                        y=num_col,
                        aggregation="sum",
                        sort_by="y_desc",
                        top_n=15,
                        title=f"Total {num_col} by {cat_col}",
                    ),
                    score=98,
                    title=f"Bar Chart — Total {num_col} by {cat_col}",
                    reason_key="recommender.reason.cat_num_bar",
                    reason_text=f"Category + Numeric: aggregates {num_col} across {cat_col} to rank top performers.",
                )
            )
            recs.append(
                Recommendation(
                    chart_type="box",
                    spec=ChartSpec(
                        chart_type="box",
                        x=cat_col,
                        y=num_col,
                        title=f"{num_col} Distribution across {cat_col}",
                    ),
                    score=88,
                    title=f"Box Plot — {num_col} Distribution across {cat_col}",
                    reason_key="recommender.reason.cat_num_box",
                    reason_text=f"Compares median, spread, and outlier variations of {num_col} between categories.",
                )
            )
            if n_unique <= 7:
                recs.append(
                    Recommendation(
                        chart_type="donut",
                        spec=ChartSpec(
                            chart_type="donut",
                            x=cat_col,
                            y=num_col,
                            aggregation="sum",
                            title=f"Share of {num_col} by {cat_col}",
                        ),
                        score=84,
                        title=f"Donut Chart — Share of {num_col} by {cat_col}",
                        reason_key="recommender.reason.cat_num_donut",
                        reason_text=f"Few categories ({n_unique}): illustrates the percentage contribution of each category to total {num_col}.",
                    )
                )

        # 2 Numeric -> Scatter
        elif len(numerics) == 2:
            x_col, y_col = numerics[0], numerics[1]
            recs.append(
                Recommendation(
                    chart_type="scatter",
                    spec=ChartSpec(
                        chart_type="scatter",
                        x=x_col,
                        y=y_col,
                        title=f"{y_col} vs {x_col}",
                    ),
                    score=96,
                    title=f"Scatter Plot — {y_col} vs {x_col}",
                    reason_key="recommender.reason.2num_scatter",
                    reason_text=f"Two numeric variables: reveals direct correlation, linear patterns, or clusters between {x_col} and {y_col}.",
                )
            )

        # 2 Categorical -> Heatmap Cross-Tab
        elif len(categoricals) == 2:
            c1, c2 = categoricals[0], categoricals[1]
            recs.append(
                Recommendation(
                    chart_type="heatmap",
                    spec=ChartSpec(
                        chart_type="heatmap",
                        x=c1,
                        y=c2,
                        title=f"Joint Frequency: {c1} × {c2}",
                    ),
                    score=90,
                    title=f"Heatmap — Joint Frequency Matrix",
                    reason_key="recommender.reason.2cat_heatmap",
                    reason_text=f"Two categorical columns: a 2D cross-tab matrix uncovers co-occurrence patterns.",
                )
            )

        # Datetime + Categorical -> Grouped Count Bar
        elif datetimes and categoricals:
            dt_col = datetimes[0]
            cat_col = categoricals[0]
            recs.append(
                Recommendation(
                    chart_type="bar",
                    spec=ChartSpec(
                        chart_type="bar",
                        x=dt_col,
                        color=cat_col,
                        aggregation="count",
                        title=f"Activity by {cat_col} over {dt_col}",
                    ),
                    score=88,
                    title=f"Bar Chart — Activity by {cat_col} over Time",
                    reason_key="recommender.reason.date_cat_bar",
                    reason_text=f"Datetime + Category: shows frequency of {cat_col} occurrences over {dt_col}.",
                )
            )

    # ----------------------------------------------------------------------- #
    # 3 COLUMNS
    # ----------------------------------------------------------------------- #
    elif len(valid_cols) == 3:
        # Datetime + Category + Numeric -> Multi-line
        if datetimes and categoricals and numerics:
            dt_col = datetimes[0]
            cat_col = categoricals[0]
            num_col = numerics[0]
            recs.append(
                Recommendation(
                    chart_type="line",
                    spec=ChartSpec(
                        chart_type="line",
                        x=dt_col,
                        y=num_col,
                        color=cat_col,
                        aggregation="mean",
                        sort_by="x_asc",
                        title=f"{num_col} over {dt_col} by {cat_col}",
                    ),
                    score=96,
                    title=f"Multi-Line Chart — Trends by Segment",
                    reason_key="recommender.reason.date_cat_num_line",
                    reason_text=f"Time-series comparison: tracks how {num_col} changes over time across different {cat_col} segments.",
                )
            )

        # 2 Categoricals + 1 Numeric -> Grouped Bar, Treemap
        elif len(categoricals) >= 2 and numerics:
            c1, c2 = categoricals[0], categoricals[1]
            num_col = numerics[0]
            recs.append(
                Recommendation(
                    chart_type="bar",
                    spec=ChartSpec(
                        chart_type="bar",
                        x=c1,
                        y=num_col,
                        color=c2,
                        barmode="group",
                        aggregation="sum",
                        top_n=10,
                        title=f"{num_col} by {c1} and {c2}",
                    ),
                    score=94,
                    title=f"Grouped Bar Chart — {num_col} by {c1} & {c2}",
                    reason_key="recommender.reason.2cat_1num_bar",
                    reason_text=f"Grouped bars compare {num_col} across the primary category {c1} subdivided by {c2}.",
                )
            )
            recs.append(
                Recommendation(
                    chart_type="treemap",
                    spec=ChartSpec(
                        chart_type="treemap",
                        x=c1,
                        color=c2,
                        y=num_col,
                        aggregation="sum",
                        title=f"Hierarchy of {num_col}",
                    ),
                    score=88,
                    title=f"Treemap — Hierarchical Share",
                    reason_key="recommender.reason.2cat_1num_treemap",
                    reason_text=f"Treemap nests {c2} within {c1} with rectangle size scaled to {num_col}.",
                )
            )

        # 1 Categorical + 2 Numerics -> Color Scatter
        elif categoricals and len(numerics) >= 2:
            cat_col = categoricals[0]
            n1, n2 = numerics[0], numerics[1]
            recs.append(
                Recommendation(
                    chart_type="scatter",
                    spec=ChartSpec(
                        chart_type="scatter",
                        x=n1,
                        y=n2,
                        color=cat_col,
                        title=f"{n2} vs {n1} by {cat_col}",
                    ),
                    score=94,
                    title=f"Color Scatter Plot — Groups in 2D Space",
                    reason_key="recommender.reason.cat_2num_scatter",
                    reason_text=f"Scatter plot of {n1} and {n2} with points color-coded by {cat_col} to identify subgroup clusters.",
                )
            )

    # Universal fallback if no specialized rule triggered
    if not recs and valid_cols:
        c1 = valid_cols[0]
        c2 = valid_cols[1] if len(valid_cols) > 1 else None
        recs.append(
            Recommendation(
                chart_type="bar",
                spec=ChartSpec(
                    chart_type="bar",
                    x=c1,
                    color=c2,
                    aggregation="count",
                    title=f"{c1} Frequency Overview",
                ),
                score=75,
                title=f"Bar Chart — {c1} Overview",
                reason_key="recommender.reason.fallback",
                reason_text=f"Frequency counts for {c1}.",
            )
        )

    # Sort recommendations by descending score
    recs.sort(key=lambda r: r.score, reverse=True)
    return recs
