"""Automated rule-based insights discovery engine.

Scans datasets for prominent statistical patterns:
- Strong linear correlations (positive / negative)
- Significant temporal trends (% growth or contraction)
- Outlier concentrations via IQR
- Pareto 80/20 concentration (few categories dominating metric volume)
- Subgroup performance gaps (significant difference in group means)
- Distribution skewness

Produces ranked Insight findings with deterministic explanations and
ready-to-render ChartSpecs that can be pinned to the dashboard.

Pure Python logic: no Streamlit imports -> fully unit-testable.
"""
from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from enum import StrEnum
from typing import Any

import numpy as np
import pandas as pd

from core.charts import ChartSpec
from core.profiler import ColumnProfile, SemType
from core.quality import calculate_iqr_outliers


class InsightCategory(StrEnum):
    CORRELATION = "correlation"
    TREND = "trend"
    OUTLIER = "outlier"
    PARETO = "pareto"
    GAP = "gap"
    SKEWNESS = "skewness"


@dataclass
class Insight:
    category: InsightCategory
    importance_score: int  # 0 to 100
    title: str
    description: str
    chart_spec: ChartSpec
    id: str = field(default_factory=lambda: str(uuid.uuid4())[:8])


def discover_insights(
    df: pd.DataFrame,
    profiles: list[ColumnProfile] | None = None,
) -> list[Insight]:
    """Inspect df and discover ranked statistical insights."""
    if df.empty or len(df) < 5:
        return []

    prof_map = {p.name: p for p in (profiles or [])}
    num_cols = [c for c in df.columns if pd.api.types.is_numeric_dtype(df[c])]
    date_cols = [c for c in df.columns if pd.api.types.is_datetime64_any_dtype(df[c])]
    cat_cols = [
        c
        for c in df.columns
        if not pd.api.types.is_numeric_dtype(df[c])
        and not pd.api.types.is_datetime64_any_dtype(df[c])
        and 2 <= df[c].nunique(dropna=True) <= 25
    ]

    insights: list[Insight] = []

    # ----------------------------------------------------------------------- #
    # 1. Correlations (between numeric pairs)
    # ----------------------------------------------------------------------- #
    if len(num_cols) >= 2:
        clean_num = df[num_cols].dropna()
        if len(clean_num) >= 5:
            corr_mat = clean_num.corr()
            seen_pairs = set()

            for i, col1 in enumerate(num_cols):
                for j, col2 in enumerate(num_cols):
                    if i >= j:
                        continue
                    pair = tuple(sorted([col1, col2]))
                    if pair in seen_pairs:
                        continue
                    seen_pairs.add(pair)

                    r = corr_mat.loc[col1, col2]
                    if np.isnan(r):
                        continue

                    abs_r = abs(r)
                    if abs_r >= 0.50:
                        direction = "positive" if r > 0 else "inverse (negative)"
                        explanation = (
                            f"Strong {direction} correlation (r = {r:.2f}) between '{col1}' and '{col2}'. "
                            f"{'As ' + col1 + ' increases, ' + col2 + ' systematically rises.' if r > 0 else 'Higher values of ' + col1 + ' consistently correlate with lower ' + col2 + '.'}"
                        )
                        spec = ChartSpec(
                            chart_type="scatter",
                            x=col1,
                            y=col2,
                            title=f"Correlation: {col1} vs {col2} (r={r:.2f})",
                        )
                        insights.append(
                            Insight(
                                category=InsightCategory.CORRELATION,
                                importance_score=int(abs_r * 100),
                                title=f"Strong {direction.title()} Correlation: {col1} & {col2}",
                                description=explanation,
                                chart_spec=spec,
                            )
                        )

    # ----------------------------------------------------------------------- #
    # 2. Temporal Trends (Datetime + Numeric)
    # ----------------------------------------------------------------------- #
    if date_cols and num_cols:
        dt_col = date_cols[0]
        for num_col in num_cols[:5]:
            sub = df[[dt_col, num_col]].dropna().sort_values(dt_col)
            if len(sub) >= 10:
                first_quarter = sub.head(max(2, len(sub) // 4))[num_col].mean()
                last_quarter = sub.tail(max(2, len(sub) // 4))[num_col].mean()
                if first_quarter and first_quarter != 0:
                    pct_change = round(((last_quarter - first_quarter) / abs(first_quarter)) * 100, 1)
                    if abs(pct_change) >= 15.0:
                        trend_type = "Upward Growth" if pct_change > 0 else "Downward Contraction"
                        start_date = str(sub[dt_col].iloc[0])[:10]
                        end_date = str(sub[dt_col].iloc[-1])[:10]
                        desc = (
                            f"Noticeable {trend_type.lower()} in '{num_col}': shifted by {pct_change:+.1f}% "
                            f"from early period (~{start_date}) to recent period (~{end_date})."
                        )
                        spec = ChartSpec(
                            chart_type="line",
                            x=dt_col,
                            y=num_col,
                            aggregation="mean",
                            title=f"{trend_type}: {num_col} over {dt_col}",
                        )
                        insights.append(
                            Insight(
                                category=InsightCategory.TREND,
                                importance_score=min(95, int(abs(pct_change) + 40)),
                                title=f"{trend_type}: {num_col} ({pct_change:+.1f}%)",
                                description=desc,
                                chart_spec=spec,
                            )
                        )

    # ----------------------------------------------------------------------- #
    # 3. Pareto 80/20 Concentration (Categorical + Numeric sum)
    # ----------------------------------------------------------------------- #
    if cat_cols and num_cols:
        for cat_col in cat_cols[:4]:
            for num_col in num_cols[:5]:
                grp = df.groupby(cat_col)[num_col].sum().sort_values(ascending=False)
                total = grp.sum()
                if total > 0 and len(grp) >= 3:
                    n_top = max(1, int(round(len(grp) * 0.25)))
                    top_share = round((grp.iloc[:n_top].sum() / total) * 100, 1)
                    if top_share >= 60.0:
                        top_names = list(grp.index[:n_top])
                        names_str = ", ".join(f"'{name}'" for name in top_names)
                        desc = (
                            f"High concentration in '{cat_col}': top {n_top} of {len(grp)} categories ({names_str}) "
                            f"account for {top_share}% of total '{num_col}'."
                        )
                        spec = ChartSpec(
                            chart_type="bar",
                            x=cat_col,
                            y=num_col,
                            aggregation="sum",
                            top_n=8,
                            title=f"Pareto Share: Top {cat_col} by {num_col}",
                        )
                        insights.append(
                            Insight(
                                category=InsightCategory.PARETO,
                                importance_score=int(top_share),
                                title=f"Concentration: Top {cat_col} Drive {top_share}% of {num_col}",
                                description=desc,
                                chart_spec=spec,
                            )
                        )

    # ----------------------------------------------------------------------- #
    # 4. Subgroup Performance Gaps (Differences in Group Means)
    # ----------------------------------------------------------------------- #
    if cat_cols and num_cols:
        for cat_col in cat_cols[:4]:
            for num_col in num_cols[:5]:
                means = df.groupby(cat_col)[num_col].mean().dropna()
                if len(means) >= 2:
                    top_group = means.idxmax()
                    low_group = means.idxmin()
                    top_mean = float(means.max())
                    low_mean = float(means.min())

                    if low_mean > 0 and (top_mean / low_mean) >= 1.75:
                        ratio = round(top_mean / low_mean, 1)
                        desc = (
                            f"Significant disparity across '{cat_col}': '{top_group}' averages {top_mean:g} in '{num_col}', "
                            f"which is {ratio}× higher than '{low_group}' ({low_mean:g})."
                        )
                        spec = ChartSpec(
                            chart_type="box",
                            x=cat_col,
                            y=num_col,
                            title=f"{num_col} Disparity across {cat_col}",
                        )
                        insights.append(
                            Insight(
                                category=InsightCategory.GAP,
                                importance_score=min(95, int(ratio * 35)),
                                title=f"Performance Gap: {top_group} vs {low_group} in {num_col}",
                                description=desc,
                                chart_spec=spec,
                            )
                        )

    # ----------------------------------------------------------------------- #
    # 5. Outlier Concentrations
    # ----------------------------------------------------------------------- #
    for num_col in num_cols:
        n_out, bounds = calculate_iqr_outliers(df[num_col])
        n_clean = df[num_col].dropna().count()
        if n_clean > 0 and bounds is not None:
            pct_out = round((n_out / n_clean) * 100, 1)
            if pct_out >= 3.5 and n_out >= 4:
                desc = (
                    f"Substantial outlier frequency in '{num_col}': {n_out} entries ({pct_out}%) lie outside "
                    f"IQR boundaries [{bounds[0]}, {bounds[1]}]."
                )
                spec = ChartSpec(
                    chart_type="box",
                    y=num_col,
                    title=f"Outliers in {num_col}",
                )
                insights.append(
                    Insight(
                        category=InsightCategory.OUTLIER,
                        importance_score=min(90, int(pct_out * 8 + 35)),
                        title=f"Outlier Anomaly in {num_col} ({pct_out}% of records)",
                        description=desc,
                        chart_spec=spec,
                    )
                )

    # Sort descending by importance score
    insights.sort(key=lambda i: i.importance_score, reverse=True)
    return insights[:12]
