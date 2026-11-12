"""Dataset health assessment and quality scoring.

Calculates an overall health score (0-100) based on completeness, uniqueness,
validity, and consistency. Identifies missingness, duplicate rows, IQR outliers,
and constant columns, and generates actionable, rule-based suggestions that can
be directly turned into cleaning recipe steps.

Pure Python logic: no Streamlit imports -> fully unit-testable.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

import numpy as np
import pandas as pd

from core.profiler import ColumnProfile, SemType


@dataclass
class QualitySuggestion:
    id: str
    column: str | None
    issue_type: str  # "missing", "duplicates", "outliers", "constant"
    severity: str  # "high", "medium", "low"
    title_key: str  # i18n key for title
    message_key: str  # i18n key for explanation
    message_kwargs: dict[str, Any] = field(default_factory=dict)
    action_type: str = ""  # recipe operation name, e.g. "fill_na", "drop_duplicates"
    action_params: dict[str, Any] = field(default_factory=dict)


@dataclass
class ColumnQuality:
    name: str
    sem_type: SemType
    dtype: str
    n_rows: int
    n_missing: int
    pct_missing: float  # 0.0 to 100.0
    n_unique: int
    pct_unique: float  # 0.0 to 100.0
    is_constant: bool
    n_outliers: int = 0
    pct_outliers: float = 0.0  # 0.0 to 100.0
    outlier_bounds: tuple[float, float] | None = None
    stats: dict[str, Any] = field(default_factory=dict)


@dataclass
class QualityReport:
    health_score: int  # 0 to 100
    completeness_score: int  # 0 to 100
    uniqueness_score: int  # 0 to 100
    validity_score: int  # 0 to 100
    consistency_score: int  # 0 to 100
    n_rows: int
    n_cols: int
    total_cells: int
    total_missing: int
    pct_missing: float  # 0.0 to 100.0
    n_duplicates: int
    pct_duplicates: float  # 0.0 to 100.0
    columns: dict[str, ColumnQuality] = field(default_factory=dict)
    suggestions: list[QualitySuggestion] = field(default_factory=list)


def calculate_iqr_outliers(series: pd.Series) -> tuple[int, tuple[float, float] | None]:
    """Calculate outlier count and bounds using Tukey's 1.5 * IQR rule.

    Returns (outlier_count, (lower_bound, upper_bound)) or (0, None).
    """
    if pd.api.types.is_bool_dtype(series):
        return 0, None

    clean = pd.to_numeric(series, errors="coerce").dropna()
    clean = clean.astype(float)
    if len(clean) < 4:
        return 0, None

    q25 = float(clean.quantile(0.25))
    q75 = float(clean.quantile(0.75))
    iqr = q75 - q25

    if iqr == 0:
        return 0, None

    lower_bound = round(q25 - 1.5 * iqr, 4)
    upper_bound = round(q75 + 1.5 * iqr, 4)

    outliers = ((clean < lower_bound) | (clean > upper_bound)).sum()
    return int(outliers), (lower_bound, upper_bound)


def assess_quality(
    df: pd.DataFrame,
    profiles: list[ColumnProfile] | None = None,
    conversion_failures: dict[str, int] | None = None,
) -> QualityReport:
    """Assess overall dataset health, column statistics, and actionable suggestions."""
    n_rows, n_cols = df.shape
    total_cells = n_rows * n_cols

    if n_rows == 0 or n_cols == 0:
        return QualityReport(
            health_score=100,
            completeness_score=100,
            uniqueness_score=100,
            validity_score=100,
            consistency_score=100,
            n_rows=n_rows,
            n_cols=n_cols,
            total_cells=0,
            total_missing=0,
            pct_missing=0.0,
            n_duplicates=0,
            pct_duplicates=0.0,
            columns={},
            suggestions=[],
        )

    profile_map = {p.name: p for p in (profiles or [])}
    failures = conversion_failures or {}

    total_missing = int(df.isna().sum().sum())
    pct_missing = round((total_missing / total_cells) * 100, 2) if total_cells > 0 else 0.0

    n_duplicates = int(df.duplicated().sum())
    pct_duplicates = round((n_duplicates / n_rows) * 100, 2) if n_rows > 0 else 0.0

    col_qualities: dict[str, ColumnQuality] = {}
    suggestions: list[QualitySuggestion] = []
    total_numeric_values = 0
    total_outliers = 0
    constant_col_count = 0

    # 1. Dataset-wide duplicate suggestion
    if n_duplicates > 0:
        suggestions.append(
            QualitySuggestion(
                id="dedupe_dataset",
                column=None,
                issue_type="duplicates",
                severity="high" if pct_duplicates > 5.0 else "medium",
                title_key="quality.suggestion.duplicates.title",
                message_key="quality.suggestion.duplicates.desc",
                message_kwargs={"count": n_duplicates, "pct": pct_duplicates},
                action_type="drop_duplicates",
                action_params={"op": "drop_duplicates"},
            )
        )

    # 2. Column-by-column inspection
    for col in df.columns:
        s = df[col]
        prof = profile_map.get(col)
        sem_type = prof.sem_type if prof else SemType.TEXT

        n_missing_col = int(s.isna().sum())
        pct_missing_col = round((n_missing_col / n_rows) * 100, 2)
        n_unique_col = int(s.nunique(dropna=True))
        pct_unique_col = round((n_unique_col / n_rows) * 100, 2)
        is_constant = bool(n_unique_col <= 1 and n_rows > 1)
        if is_constant:
            constant_col_count += 1

        stats: dict[str, Any] = {}
        n_outliers = 0
        pct_outliers = 0.0
        outlier_bounds = None

        if (sem_type == SemType.NUMERIC or pd.api.types.is_numeric_dtype(s)) and not pd.api.types.is_bool_dtype(s):
            clean_num = pd.to_numeric(s, errors="coerce").dropna().astype(float)
            if not clean_num.empty:
                stats["min"] = float(clean_num.min())
                stats["max"] = float(clean_num.max())
                stats["mean"] = round(float(clean_num.mean()), 3)
                stats["median"] = round(float(clean_num.median()), 3)
                stats["std"] = round(float(clean_num.std()), 3) if len(clean_num) > 1 else 0.0
                total_numeric_values += len(clean_num)

                n_outliers, outlier_bounds = calculate_iqr_outliers(clean_num)
                pct_outliers = round((n_outliers / len(clean_num)) * 100, 2) if len(clean_num) > 0 else 0.0
                total_outliers += n_outliers
        elif sem_type in (SemType.CATEGORICAL, SemType.BOOLEAN, SemType.TEXT):
            top_counts = s.dropna().value_counts().head(5).to_dict()
            stats["top_values"] = {str(k): int(v) for k, v in top_counts.items()}
            if not s.dropna().empty:
                mode_val = s.mode()
                stats["mode"] = str(mode_val.iloc[0]) if not mode_val.empty else None
        elif sem_type == SemType.DATETIME:
            try:
                dt_clean = pd.to_datetime(s, errors="coerce").dropna()
                if not dt_clean.empty:
                    stats["min_date"] = str(dt_clean.min())
                    stats["max_date"] = str(dt_clean.max())
            except Exception:
                pass

        col_quality = ColumnQuality(
            name=col,
            sem_type=sem_type,
            dtype=str(s.dtype),
            n_rows=n_rows,
            n_missing=n_missing_col,
            pct_missing=pct_missing_col,
            n_unique=n_unique_col,
            pct_unique=pct_unique_col,
            is_constant=is_constant,
            n_outliers=n_outliers,
            pct_outliers=pct_outliers,
            outlier_bounds=outlier_bounds,
            stats=stats,
        )
        col_qualities[col] = col_quality

        # Column suggestions
        # Missing values suggestion
        if pct_missing_col > 60.0:
            suggestions.append(
                QualitySuggestion(
                    id=f"drop_col_{col}",
                    column=col,
                    issue_type="missing",
                    severity="high",
                    title_key="quality.suggestion.drop_col.title",
                    message_key="quality.suggestion.drop_col.desc",
                    message_kwargs={"column": col, "pct": pct_missing_col},
                    action_type="drop_columns",
                    action_params={"op": "drop_columns", "columns": [col]},
                )
            )
        elif n_missing_col > 0:
            if sem_type == SemType.NUMERIC:
                fill_val = stats.get("median", stats.get("mean", 0))
                suggestions.append(
                    QualitySuggestion(
                        id=f"fill_median_{col}",
                        column=col,
                        issue_type="missing",
                        severity="medium",
                        title_key="quality.suggestion.fill_median.title",
                        message_key="quality.suggestion.fill_median.desc",
                        message_kwargs={"column": col, "count": n_missing_col, "val": fill_val},
                        action_type="fill_na",
                        action_params={"op": "fill_na", "column": col, "strategy": "median", "value": fill_val},
                    )
                )
            elif sem_type == SemType.CATEGORICAL:
                mode_val = stats.get("mode")
                if mode_val is not None:
                    suggestions.append(
                        QualitySuggestion(
                            id=f"fill_mode_{col}",
                            column=col,
                            issue_type="missing",
                            severity="medium",
                            title_key="quality.suggestion.fill_mode.title",
                            message_key="quality.suggestion.fill_mode.desc",
                            message_kwargs={"column": col, "count": n_missing_col, "val": mode_val},
                            action_type="fill_na",
                            action_params={"op": "fill_na", "column": col, "strategy": "mode", "value": mode_val},
                        )
                    )
            else:
                suggestions.append(
                    QualitySuggestion(
                        id=f"drop_na_{col}",
                        column=col,
                        issue_type="missing",
                        severity="low",
                        title_key="quality.suggestion.drop_na.title",
                        message_key="quality.suggestion.drop_na.desc",
                        message_kwargs={"column": col, "count": n_missing_col},
                        action_type="drop_na",
                        action_params={"op": "drop_na", "columns": [col], "how": "any"},
                    )
                )

        # Constant column suggestion
        if is_constant:
            suggestions.append(
                QualitySuggestion(
                    id=f"constant_col_{col}",
                    column=col,
                    issue_type="constant",
                    severity="medium",
                    title_key="quality.suggestion.constant.title",
                    message_key="quality.suggestion.constant.desc",
                    message_kwargs={"column": col},
                    action_type="drop_columns",
                    action_params={"op": "drop_columns", "columns": [col]},
                )
            )

        # Outlier suggestion
        if n_outliers > 0 and outlier_bounds is not None:
            suggestions.append(
                QualitySuggestion(
                    id=f"cap_outliers_{col}",
                    column=col,
                    issue_type="outliers",
                    severity="medium" if pct_outliers > 3.0 else "low",
                    title_key="quality.suggestion.outliers.title",
                    message_key="quality.suggestion.outliers.desc",
                    message_kwargs={
                        "column": col,
                        "count": n_outliers,
                        "lower": outlier_bounds[0],
                        "upper": outlier_bounds[1],
                    },
                    action_type="cap_outliers",
                    action_params={
                        "op": "cap_outliers",
                        "column": col,
                        "method": "iqr",
                        "lower": outlier_bounds[0],
                        "upper": outlier_bounds[1],
                    },
                )
            )

    # 3. Health Score Calculation (0 - 100)
    # A. Completeness: penalize cell missingness
    completeness_score = max(0, int(round((1.0 - (total_missing / total_cells)) * 100)))

    # B. Uniqueness: penalize duplicate rows
    uniqueness_score = max(0, int(round((1.0 - (n_duplicates / n_rows)) * 100)))

    # C. Validity: penalize outliers and constant columns
    outlier_rate = (total_outliers / total_numeric_values) if total_numeric_values > 0 else 0.0
    constant_rate = (constant_col_count / n_cols) if n_cols > 0 else 0.0
    validity_penalty = (outlier_rate * 2.0) + (constant_rate * 0.5)
    validity_score = max(0, int(round((1.0 - min(1.0, validity_penalty)) * 100)))

    # D. Consistency: penalize type conversion failures
    total_failures = sum(failures.values())
    failure_rate = (total_failures / total_cells) if total_cells > 0 else 0.0
    consistency_score = max(0, int(round((1.0 - min(1.0, failure_rate * 5.0)) * 100)))

    # Weighted overall health score:
    # 40% Completeness + 25% Uniqueness + 25% Validity + 10% Consistency
    health_score = int(
        round(
            0.40 * completeness_score
            + 0.25 * uniqueness_score
            + 0.25 * validity_score
            + 0.10 * consistency_score
        )
    )
    health_score = max(0, min(100, health_score))

    return QualityReport(
        health_score=health_score,
        completeness_score=completeness_score,
        uniqueness_score=uniqueness_score,
        validity_score=validity_score,
        consistency_score=consistency_score,
        n_rows=n_rows,
        n_cols=n_cols,
        total_cells=total_cells,
        total_missing=total_missing,
        pct_missing=pct_missing,
        n_duplicates=n_duplicates,
        pct_duplicates=pct_duplicates,
        columns=col_qualities,
        suggestions=suggestions,
    )
