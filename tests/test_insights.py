"""Unit tests for core/insights.py."""
import numpy as np
import pandas as pd
import pytest

from core.insights import InsightCategory, discover_insights


@pytest.fixture
def df_patterns():
    np.random.seed(42)
    n = 100
    dates = pd.date_range("2024-01-01", periods=n, freq="D")
    # Col A and Col B correlated
    col_a = np.linspace(10, 100, n) + np.random.normal(0, 2, n)
    col_b = 2.5 * col_a + np.random.normal(0, 5, n)
    # Pareto categories: "Dominant" has huge values, others small
    cats = ["Dominant"] * 40 + ["Other1"] * 20 + ["Other2"] * 20 + ["Other3"] * 20
    revenue = [1000.0 if c == "Dominant" else 10.0 for c in cats]
    # Outliers
    spikes = np.random.normal(50, 5, n)
    spikes[0] = 500.0
    spikes[1] = 600.0
    spikes[2] = 700.0
    spikes[3] = 800.0

    return pd.DataFrame({
        "date": dates,
        "col_a": col_a,
        "col_b": col_b,
        "category": cats,
        "revenue": revenue,
        "spikes": spikes,
    })


def test_discover_correlation(df_patterns):
    insights = discover_insights(df_patterns)
    corr_insights = [i for i in insights if i.category == InsightCategory.CORRELATION]
    assert len(corr_insights) > 0
    assert "col_a" in corr_insights[0].title or "col_b" in corr_insights[0].title


def test_discover_trend(df_patterns):
    insights = discover_insights(df_patterns)
    trend_insights = [i for i in insights if i.category == InsightCategory.TREND]
    assert len(trend_insights) > 0
    assert any("col_a" in t.title or "col_b" in t.title for t in trend_insights)


def test_discover_pareto(df_patterns):
    insights = discover_insights(df_patterns)
    pareto_insights = [i for i in insights if i.category == InsightCategory.PARETO]
    assert len(pareto_insights) > 0
    assert "category" in pareto_insights[0].description


def test_discover_outliers(df_patterns):
    insights = discover_insights(df_patterns)
    out_insights = [i for i in insights if i.category == InsightCategory.OUTLIER]
    assert len(out_insights) > 0
    assert any("spikes" in o.title for o in out_insights)


def test_empty_df():
    empty_df = pd.DataFrame()
    assert discover_insights(empty_df) == []
