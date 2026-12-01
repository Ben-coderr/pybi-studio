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


# ---- bilingual / robustness (Dec 2026) ----

@pytest.fixture
def df_sales():
    n = 120
    return pd.DataFrame({
        "order_date": pd.date_range("2023-01-01", periods=n, freq="5D"),
        "region": (["North", "South", "East"] * n)[:n],
        "sales_channel": (["Online", "Store"] * n)[:n],
        "product_category": (["Tech", "Office", "Home", "Toys"] * n)[:n],
        "unit_price": [float(10 + i % 7) for i in range(n)],
        "revenue": [float(100 + i) for i in range(n)],
        "failure": [i % 9 == 0 for i in range(n)],
    })


@pytest.mark.parametrize(
    "query, expected",
    [
        ("revenu moyen par région", ("bar", "region", "revenue", "mean")),
        ("nombre de commandes par canal de vente", ("bar", "sales_channel", None, "count")),
        ("part du revenu par catégorie en camembert", ("pie", "product_category", "revenue", "sum")),
        ("top 5 product category by revenue", ("bar", "product_category", "revenue", "sum")),
        ("prix unitaire moyen par région", ("bar", "region", "unit_price", "mean")),
        ("unit price by region", ("bar", "region", "unit_price", "mean")),  # prices are averaged, never summed
    ],
)
def test_parser_bilingual_queries(df_sales, query, expected):
    spec = _offline_rule_parser(query, df_sales)
    assert spec is not None
    assert (spec.chart_type, spec.x, spec.y, spec.aggregation) == expected


@pytest.mark.parametrize("query", ["total revenue by month", "revenu total par mois", "monthly revenue"])
def test_parser_time_grain(df_sales, query):
    spec = _offline_rule_parser(query, df_sales)
    assert (spec.chart_type, spec.x, spec.y, spec.time_grain) == ("line", "order_date", "revenue", "M")


def test_month_grain_really_groups_by_month(df_sales):
    from core.charts import build_chart_with_data

    spec = _offline_rule_parser("total revenue by month", df_sales)
    _, rows = build_chart_with_data(spec, df_sales)
    assert len(rows) == df_sales["order_date"].dt.to_period("M").nunique()


def test_parser_vs_puts_first_column_on_y(df_sales):
    spec = _offline_rule_parser("revenue vs unit price", df_sales)
    assert (spec.chart_type, spec.y, spec.x) == ("scatter", "revenue", "unit_price")


def test_parser_sums_yes_no_flag(df_sales):
    spec = _offline_rule_parser("failures by region", df_sales)
    assert (spec.x, spec.y, spec.aggregation) == ("region", "failure", "sum")


def test_parser_does_not_match_inside_words():
    df = pd.DataFrame({"vs": [1, 2], "min": [3, 4], "box": ["a", "b"]})
    assert _offline_rule_parser("canvas inbox admin", df) is None
