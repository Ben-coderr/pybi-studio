"""Unit tests for core/quality.py."""
import numpy as np
import pandas as pd
import pytest

from core.profiler import ColumnProfile, SemType
from core.quality import assess_quality, calculate_iqr_outliers


def test_clean_dataframe():
    df = pd.DataFrame({
        "a": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        "b": ["x", "y", "x", "y", "x", "y", "x", "y", "x", "y"],
    })
    profiles = [
        ColumnProfile("a", "int64", SemType.NUMERIC, 0, 0.0, 10, ["1", "2"]),
        ColumnProfile("b", "string", SemType.CATEGORICAL, 0, 0.0, 2, ["x", "y"]),
    ]
    report = assess_quality(df, profiles)
    assert report.health_score == 100
    assert report.completeness_score == 100
    assert report.uniqueness_score == 100
    assert report.validity_score == 100
    assert report.total_missing == 0
    assert report.n_duplicates == 0
    assert len(report.suggestions) == 0


def test_duplicates_detection():
    df = pd.DataFrame({
        "a": [1, 2, 1, 2, 1, 2],
        "b": ["x", "y", "x", "y", "x", "y"],
    })
    report = assess_quality(df)
    assert report.n_duplicates == 4
    assert report.uniqueness_score < 100
    assert any(s.issue_type == "duplicates" for s in report.suggestions)


def test_missing_values_and_suggestions():
    df = pd.DataFrame({
        "num": [10.0, 20.0, np.nan, 40.0, 50.0],
        "cat": ["A", "A", "B", np.nan, "A"],
        "mostly_nan": [np.nan, np.nan, np.nan, np.nan, 1.0],
    })
    profiles = [
        ColumnProfile("num", "float64", SemType.NUMERIC, 1, 20.0, 4, ["10.0"]),
        ColumnProfile("cat", "string", SemType.CATEGORICAL, 1, 20.0, 2, ["A"]),
        ColumnProfile("mostly_nan", "float64", SemType.NUMERIC, 4, 80.0, 1, ["1.0"]),
    ]
    report = assess_quality(df, profiles)
    assert report.completeness_score < 100
    assert report.total_missing == 6

    # check suggestions
    actions = [s.action_type for s in report.suggestions]
    assert "fill_na" in actions
    assert "drop_columns" in actions  # for mostly_nan (>60% missing)

    # num suggestion should suggest median
    num_s = next(s for s in report.suggestions if s.column == "num")
    assert num_s.action_params["strategy"] == "median"

    # cat suggestion should suggest mode
    cat_s = next(s for s in report.suggestions if s.column == "cat")
    assert cat_s.action_params["strategy"] == "mode"


def test_iqr_outliers():
    # 10 values around 10-15, plus extreme outliers 100 and -50
    vals = pd.Series([10.0, 11.0, 12.0, 13.0, 11.5, 12.5, 14.0, 10.5, 12.0, 13.5, 100.0, -50.0])
    n_outliers, bounds = calculate_iqr_outliers(vals)
    assert n_outliers == 2
    assert bounds is not None
    assert bounds[0] < 10.0
    assert bounds[1] > 14.0

    df = pd.DataFrame({"val": vals})
    profiles = [ColumnProfile("val", "float64", SemType.NUMERIC, 0, 0.0, 11, ["10.0"])]
    report = assess_quality(df, profiles)
    assert report.columns["val"].n_outliers == 2
    assert any(s.action_type == "cap_outliers" for s in report.suggestions)


def test_constant_column():
    df = pd.DataFrame({
        "id": [1, 2, 3, 4],
        "const": ["same", "same", "same", "same"],
    })
    report = assess_quality(df)
    assert report.columns["const"].is_constant is True
    assert any(s.action_type == "drop_columns" and s.column == "const" for s in report.suggestions)


def test_empty_and_single_row():
    empty_df = pd.DataFrame()
    report = assess_quality(empty_df)
    assert report.health_score == 100
    assert report.total_cells == 0

    single_row = pd.DataFrame({"a": [1], "b": ["x"]})
    report_single = assess_quality(single_row)
    assert report_single.health_score == 100
    assert report_single.columns["a"].is_constant is False
