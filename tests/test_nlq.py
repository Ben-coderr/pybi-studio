"""Unit tests for core/nlq.py."""
import pandas as pd
import pytest

from core.nlq import _offline_rule_parser, query_to_chart


@pytest.fixture
def df_nlq():
    return pd.DataFrame({
        "order_date": pd.date_range("2024-01-01", periods=10),
        "region": ["North", "South"] * 5,
        "sales": [100.0, 150.0, 200.0, 120.0, 80.0, 300.0, 210.0, 140.0, 95.0, 250.0],
        "profit": [20.0, 35.0, 50.0, 25.0, 15.0, 80.0, 45.0, 30.0, 18.0, 60.0],
    })


def test_offline_parser_x_by_y(df_nlq):
    spec = _offline_rule_parser("average sales by region", df_nlq)
    assert spec is not None
    assert spec.chart_type == "bar"
    assert spec.x == "region"
    assert spec.y == "sales"
    assert spec.aggregation == "mean"


def test_offline_parser_distribution(df_nlq):
    spec = _offline_rule_parser("distribution of sales", df_nlq)
    assert spec is not None
    assert spec.chart_type == "histogram"
    assert spec.x == "sales"


def test_offline_parser_trend(df_nlq):
    spec = _offline_rule_parser("trend of sales over time", df_nlq)
    assert spec is not None
    assert spec.chart_type == "line"
    assert spec.x == "order_date"
    assert spec.y == "sales"


def test_query_to_chart_empty(df_nlq):
    res = query_to_chart("", df_nlq)
    assert res.success is False


def test_query_to_chart_offline_execution(df_nlq):
    res = query_to_chart("total sales by region", df_nlq)
    assert res.success is True
    assert res.spec is not None
    assert res.spec.chart_type == "bar"
