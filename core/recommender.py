"""Smart rule-based chart recommender engine.

Inspects 1 to 3 columns, checks semantic types and cardinalities (safely
filtering ID columns out of color/grouping explosion), and outputs ranked
ChartSpec recommendations with plain-language explanations.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

import pandas as pd

from core.charts import ChartSpec
from core.profiler import ID_NAME_PATTERN, ColumnProfile, SemType

# Column-name hints (EN + FR). "Additive" measures make sense when summed
# (revenue, quantity); "intensive" ones only make sense averaged (price, rate, score).
_MONEY_HINTS = re.compile(
    r"revenue|sales|amount|profit|turnover|income|montant|chiffre|ventes|recette|benefice|bénéfice",
    re.IGNORECASE,
)
_ADDITIVE_HINTS = re.compile(
    r"total|cost|spend|volume|quantity|qty|units|count|value|cout|coût|quantite|quantité",
    re.IGNORECASE,
)
_INTENSIVE_HINTS = re.compile(
    r"price|rate|ratio|pct|percent|share|score|satisf|rating|avg|mean|age|temp|humid|pressure|"
    r"discount|margin|lat|lon|prix|taux|note|moyenne|remise|marge",
    re.IGNORECASE,
)


def suggest_measure(df: pd.DataFrame, profiles: list[ColumnProfile]) -> tuple[str | None, str]:
    """Pick the most meaningful numeric column and how to aggregate it.

    Returns (column, aggregation): an additive measure such as revenue is summed,
    an intensive one such as unit price is averaged. Summing prices is meaningless.
    """
    best: tuple[int, str, str] | None = None
    for i, p in enumerate(profiles):
        if p.sem_type != SemType.NUMERIC or p.name not in df.columns or ID_NAME_PATTERN.search(p.name):
            continue
        if pd.to_numeric(df[p.name], errors="coerce").nunique(dropna=True) <= 1:
            continue
        if _MONEY_HINTS.search(p.name):
            score, agg = 4, "sum"
        elif _ADDITIVE_HINTS.search(p.name):
            score, agg = 3, "sum"
        elif _INTENSIVE_HINTS.search(p.name):
            score, agg = 1, "mean"
        else:
            score, agg = 2, "mean"  # unknown meaning: averaging is the safe choice
        if best is None or score > best[0]:
            best = (score, p.name, agg)
    return (best[1], best[2]) if best else (None, "count")


def suggest_dimension(df: pd.DataFrame, profiles: list[ColumnProfile], exclude: tuple[str, ...] = ()) -> str | None:
    """Pick a low-cardinality categorical column (3-12 groups is ideal for a bar chart)."""
    candidates = []
    for order, p in enumerate(profiles):
        if p.sem_type not in (SemType.CATEGORICAL, SemType.BOOLEAN) or p.name not in df.columns or p.name in exclude:
            continue
        if ID_NAME_PATTERN.search(p.name):
            continue
        n = df[p.name].nunique(dropna=True)
        if 2 <= n <= 30:
            candidates.append((0 if 3 <= n <= 12 else 1, order, p.name))
    return min(candidates)[2] if candidates else None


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
    if pd.api.types.is_bool_dtype(s):
        return SemType.BOOLEAN
    if pd.api.types.is_numeric_dtype(s):
        return SemType.NUMERIC
    if pd.api.types.is_datetime64_any_dtype(s):
        return SemType.DATETIME
    return SemType.CATEGORICAL


def recommend_charts(
    selected_columns: list[str],
    df: pd.DataFrame,
    profiles: list[ColumnProfile] | None = None,
) -> list[Recommendation]:
    """Return ranked chart recommendations for 1, 2, or 3 selected columns."""
    valid_cols = [c for c in selected_columns if c in df.columns]
    if not valid_cols:
        num_cols = df.select_dtypes(include=["number"]).columns.tolist()
        if len(num_cols) >= 2:
            return [
                Recommendation(
                    chart_type="heatmap",
                    spec=ChartSpec(chart_type="heatmap", title="Correlation Matrix"),
                    score=90,
                    title="Correlation Matrix",
                    reason_key="recommender.reason.corr_matrix",
                    reason_text="Overview of linear correlations across numeric columns in the dataset.",
                )
            ]
        return []

    prof_map = {p.name: p for p in (profiles or [])}
    types = [_get_col_type(c, df, prof_map) for c in valid_cols]
    col_type_pairs = list(zip(valid_cols, types))

    numerics = [c for c, t in col_type_pairs if t == SemType.NUMERIC]
    datetimes = [c for c, t in col_type_pairs if t == SemType.DATETIME]
    categoricals = [
        c for c, t in col_type_pairs if t in (SemType.CATEGORICAL, SemType.BOOLEAN, SemType.TEXT)
    ]
    ids = [c for c, t in col_type_pairs if t == SemType.ID]

    recs: list[Recommendation] = []

    # 1 COLUMN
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
                    reason_text=f"Single numeric column: histogram shows value frequency, spread, and skewness of {col}.",
                )
            )
            recs.append(
                Recommendation(
                    chart_type="box",
                    spec=ChartSpec(chart_type="box", y=col, title=f"Box Plot of {col}"),
                    score=86,
                    title=f"Box Plot — Quartiles & Outliers of {col}",
                    reason_key="recommender.reason.1num_box",
                    reason_text=f"Highlights median, IQR spread, and extreme outliers in {col}.",
                )
            )
            recs.append(
                Recommendation(
                    chart_type="cumulative_ogive",
                    spec=ChartSpec(chart_type="cumulative_ogive", x=col, title=f"Cumulative Percentile of {col}"),
                    score=80,
                    title=f"Cumulative Ogive — Percentiles of {col}",
                    reason_key="recommender.reason.1num_ogive",
                    reason_text=f"Shows what percentage of records fall below any {col} threshold.",
                )
            )
        elif t in (SemType.CATEGORICAL, SemType.BOOLEAN, SemType.TEXT, SemType.ID):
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
                    score=94,
                    title=f"Bar Chart — Count of {col}",
                    reason_key="recommender.reason.1cat_bar",
                    reason_text=f"Compares record counts across top {col} categories.",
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
                        reason_text=f"Low cardinality ({n_unique}): donut chart clearly conveys proportional share.",
                    )
                )
        elif t == SemType.DATETIME:
            recs.append(
                Recommendation(
                    chart_type="histogram",
                    spec=ChartSpec(chart_type="histogram", x=col, title=f"Timeline Frequency of {col}"),
                    score=88,
                    title=f"Timeline Distribution — {col}",
                    reason_key="recommender.reason.1date_hist",
                    reason_text=f"Displays event frequency across temporal buckets for {col}.",
                )
            )

    # 2 COLUMNS
    elif len(valid_cols) == 2:
        if datetimes and numerics:
            dt_col, num_col = datetimes[0], numerics[0]
            recs.append(
                Recommendation(
                    chart_type="line",
                    spec=ChartSpec(
                        chart_type="line",
                        x=dt_col,
                        y=num_col,
                        aggregation="mean",
                        sort_by="x_asc",
                        title=f"{num_col} Trend over {dt_col}",
                    ),
                    score=98,
                    title=f"Line Chart — {num_col} Trend over Time",
                    reason_key="recommender.reason.date_num_line",
                    reason_text=f"Datetime + Numeric: reveals direction and turning points of {num_col} over {dt_col}.",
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
                        title=f"Volume of {num_col} over {dt_col}",
                    ),
                    score=86,
                    title=f"Area Chart — Volume of {num_col}",
                    reason_key="recommender.reason.date_num_area",
                    reason_text=f"Emphasizes accumulated magnitude of {num_col} across {dt_col}.",
                )
            )
        elif categoricals and numerics:
            cat_col, num_col = categoricals[0], numerics[0]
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
                    reason_text=f"Category + Numeric: ranks {cat_col} groups by aggregated {num_col}.",
                )
            )
            if n_unique >= 4:
                recs.append(
                    Recommendation(
                        chart_type="pareto",
                        spec=ChartSpec(
                            chart_type="pareto",
                            x=cat_col,
                            y=num_col,
                            aggregation="sum",
                            title=f"Pareto 80/20: {num_col} by {cat_col}",
                        ),
                        score=90,
                        title=f"Pareto (80/20) — Concentration of {num_col}",
                        reason_key="recommender.reason.cat_num_pareto",
                        reason_text=f"Identifies which vital few {cat_col} groups drive ~80% of {num_col}.",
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
                    score=86,
                    title=f"Box Plot — {num_col} Spread across {cat_col}",
                    reason_key="recommender.reason.cat_num_box",
                    reason_text=f"Compares medians, quartiles, and outliers of {num_col} across {cat_col}.",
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
                        score=83,
                        title=f"Donut Chart — Share of {num_col}",
                        reason_key="recommender.reason.cat_num_donut",
                        reason_text=f"Shows percentage share of {num_col} across {n_unique} categories.",
                    )
                )
        elif len(numerics) == 2:
            x_col, y_col = numerics[0], numerics[1]
            recs.append(
                Recommendation(
                    chart_type="scatter",
                    spec=ChartSpec(chart_type="scatter", x=x_col, y=y_col, title=f"{y_col} vs {x_col}"),
                    score=96,
                    title=f"Scatter Plot — {y_col} vs {x_col}",
                    reason_key="recommender.reason.2num_scatter",
                    reason_text=f"Inspects raw clusters and outliers across {x_col} and {y_col}.",
                )
            )
            recs.append(
                Recommendation(
                    chart_type="regression_scatter",
                    spec=ChartSpec(
                        chart_type="regression_scatter",
                        x=x_col,
                        y=y_col,
                        title=f"{y_col} vs {x_col} (OLS Fit)",
                    ),
                    score=92,
                    title=f"Scatter + OLS Fit — {y_col} vs {x_col}",
                    reason_key="recommender.reason.2num_reg",
                    reason_text=f"Two numeric columns: quantifies linear trend and correlation between {x_col} and {y_col}.",
                )
            )
        elif len(categoricals) == 2:
            c1, c2 = categoricals[0], categoricals[1]
            recs.append(
                Recommendation(
                    chart_type="heatmap",
                    spec=ChartSpec(chart_type="heatmap", x=c1, y=c2, title=f"Joint Frequency: {c1} × {c2}"),
                    score=90,
                    title=f"Heatmap — Joint Frequency Matrix",
                    reason_key="recommender.reason.2cat_heatmap",
                    reason_text=f"Uncovers co-occurrence density between {c1} and {c2}.",
                )
            )
        elif datetimes and categoricals:
            dt_col, cat_col = datetimes[0], categoricals[0]
            use_color = cat_col if df[cat_col].nunique(dropna=True) <= 12 else None
            recs.append(
                Recommendation(
                    chart_type="bar",
                    spec=ChartSpec(
                        chart_type="bar",
                        x=dt_col,
                        color=use_color,
                        aggregation="count",
                        title=f"Activity over {dt_col}" + (f" by {use_color}" if use_color else ""),
                    ),
                    score=88,
                    title=f"Bar Chart — Activity over Time",
                    reason_key="recommender.reason.date_cat_bar",
                    reason_text=f"Tracks occurrence counts across {dt_col}.",
                )
            )
        elif datetimes and ids:
            # Never group/color by high-cardinality ID column; count records per date
            dt_col = datetimes[0]
            recs.append(
                Recommendation(
                    chart_type="line",
                    spec=ChartSpec(
                        chart_type="line",
                        x=dt_col,
                        aggregation="count",
                        sort_by="x_asc",
                        title=f"Record Activity over {dt_col}",
                    ),
                    score=90,
                    title=f"Line Chart — Record Volume over {dt_col}",
                    reason_key="recommender.reason.date_id_count",
                    reason_text=f"Counts unique events per period along {dt_col} without exploding high-cardinality IDs.",
                )
            )

    # 3 COLUMNS
    elif len(valid_cols) == 3:
        if datetimes and categoricals and numerics:
            dt_col, cat_col, num_col = datetimes[0], categoricals[0], numerics[0]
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
                    title=f"Line Chart — Trends by {cat_col}",
                    reason_key="recommender.reason.date_cat_num_line",
                    reason_text=f"Compares temporal trajectories of {num_col} across {cat_col} segments.",
                )
            )
            recs.append(
                Recommendation(
                    chart_type="multi_line",
                    spec=ChartSpec(
                        chart_type="multi_line",
                        x=dt_col,
                        y=num_col,
                        color=cat_col,
                        aggregation="mean",
                        sort_by="x_asc",
                        title=f"Multi-Line: {num_col} over {dt_col}",
                    ),
                    score=91,
                    title=f"Multi-Line Chart — Multi-Series Comparison",
                    reason_key="recommender.reason.date_cat_num_multiline",
                    reason_text=f"Renders distinct series lines with markers across {cat_col}.",
                )
            )
        elif len(categoricals) >= 2 and numerics:
            c1, c2, num_col = categoricals[0], categoricals[1], numerics[0]
            recs.append(
                Recommendation(
                    chart_type="grouped_bar",
                    spec=ChartSpec(
                        chart_type="grouped_bar",
                        x=c1,
                        y=num_col,
                        color=c2,
                        barmode="group",
                        aggregation="sum",
                        top_n=10,
                        title=f"{num_col} by {c1} and {c2}",
                    ),
                    score=95,
                    title=f"Grouped Bar — {num_col} by {c1} & {c2}",
                    reason_key="recommender.reason.2cat_1num_bar",
                    reason_text=f"Compares {num_col} across {c1} broken down by {c2}.",
                )
            )
            recs.append(
                Recommendation(
                    chart_type="bar",
                    spec=ChartSpec(
                        chart_type="bar",
                        x=c1,
                        y=num_col,
                        color=c2,
                        barmode="stack",
                        aggregation="sum",
                        top_n=10,
                        title=f"Stacked {num_col} by {c1} and {c2}",
                    ),
                    score=92,
                    title=f"Stacked Bar — {num_col} Composition",
                    reason_key="recommender.reason.2cat_1num_stacked",
                    reason_text=f"Shows cumulative {num_col} composition across {c1} stacked by {c2}.",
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
                    reason_text=f"Nests {c2} within {c1} sized by {num_col}.",
                )
            )
        elif categoricals and len(numerics) >= 2:
            cat_col, n1, n2 = categoricals[0], numerics[0], numerics[1]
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
                    title=f"Color Scatter — {n2} vs {n1} by {cat_col}",
                    reason_key="recommender.reason.cat_2num_scatter",
                    reason_text=f"Shows subgroup clusters of {cat_col} across {n1} and {n2}.",
                )
            )
        elif len(numerics) >= 3:
            n1, n2, n3 = numerics[0], numerics[1], numerics[2]
            recs.append(
                Recommendation(
                    chart_type="bubble",
                    spec=ChartSpec(
                        chart_type="bubble",
                        x=n1,
                        y=n2,
                        size=n3,
                        title=f"{n2} vs {n1} (size: {n3})",
                    ),
                    score=93,
                    title=f"Bubble Chart — 3D Numeric Relationship",
                    reason_key="recommender.reason.3num_bubble",
                    reason_text=f"Encodes {n1}, {n2}, and magnitude {n3} in one scatter plane.",
                )
            )

    if not recs and valid_cols:
        non_id = [c for c, t in col_type_pairs if t != SemType.ID]
        c1 = non_id[0] if non_id else valid_cols[0]
        c2 = next((c for c in non_id[1:] if df[c].nunique(dropna=True) <= 15), None)
        recs.append(
            Recommendation(
                chart_type="bar",
                spec=ChartSpec(
                    chart_type="bar",
                    x=c1,
                    color=c2,
                    aggregation="count",
                    top_n=15,
                    title=f"{c1} Frequency Overview",
                ),
                score=78,
                title=f"Bar Chart — {c1} Overview",
                reason_key="recommender.reason.fallback",
                reason_text=f"Frequency counts across {c1}.",
            )
        )

    recs.sort(key=lambda r: r.score, reverse=True)
    return recs
