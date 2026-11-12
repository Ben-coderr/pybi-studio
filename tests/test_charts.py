"""Unit tests for core/charts.py and core/recommender.py."""
import pandas as pd
import pytest

from core.charts import ChartSpec, build_chart
from core.profiler import ColumnProfile, SemType
from core.recommender import recommend_charts


@pytest.fixture
def sample_data():
    return pd.DataFrame({
        "order_date": pd.date_range("2024-01-01", periods=10, freq="D"),
        "region": ["North", "South", "North", "East", "West", "North", "South", "East", "West", "North"],
        "sales": [100.0, 150.0, 200.0, 120.0, 80.0, 300.0, 210.0, 140.0, 95.0, 250.0],
        "profit": [20.0, 35.0, 50.0, 25.0, 15.0, 80.0, 45.0, 30.0, 18.0, 60.0],
        "customer_type": ["B2B", "B2C", "B2B", "B2C", "B2B", "B2C", "B2B", "B2C", "B2B", "B2C"],
    })


def test_build_chart_types(sample_data):
    # Bar with sum aggregation
    spec_bar = ChartSpec(chart_type="bar", x="region", y="sales", aggregation="sum", top_n=5)
    fig_bar = build_chart(spec_bar, sample_data)
    assert fig_bar is not None
    assert len(fig_bar.data) > 0

    # Line chart
    spec_line = ChartSpec(chart_type="line", x="order_date", y="sales", color="customer_type")
    fig_line = build_chart(spec_line, sample_data)
    assert fig_line is not None

    # Scatter
    spec_scatter = ChartSpec(chart_type="scatter", x="sales", y="profit", color="region")
    fig_scatter = build_chart(spec_scatter, sample_data)
    assert fig_scatter is not None

    # Histogram
    spec_hist = ChartSpec(chart_type="histogram", x="sales")
    fig_hist = build_chart(spec_hist, sample_data)
    assert fig_hist is not None

    # Box
    spec_box = ChartSpec(chart_type="box", x="region", y="sales")
    fig_box = build_chart(spec_box, sample_data)
    assert fig_box is not None

    # Donut
    spec_donut = ChartSpec(chart_type="donut", x="region", y="sales", aggregation="sum")
    fig_donut = build_chart(spec_donut, sample_data)
    assert fig_donut is not None

    # Heatmap (correlation)
    spec_corr = ChartSpec(chart_type="heatmap")
    fig_corr = build_chart(spec_corr, sample_data)
    assert fig_corr is not None

    # Treemap
    spec_tree = ChartSpec(chart_type="treemap", x="region", color="customer_type", y="sales", aggregation="sum")
    fig_tree = build_chart(spec_tree, sample_data)
    assert fig_tree is not None


def test_build_chart_empty():
    empty_df = pd.DataFrame()
    spec = ChartSpec(chart_type="bar", x="col")
    fig = build_chart(spec, empty_df)
    assert fig is not None


def test_recommend_1_column(sample_data):
    # 1 numeric
    recs_num = recommend_charts(["sales"], sample_data)
    assert len(recs_num) >= 2
    assert recs_num[0].chart_type in ("histogram", "box")

    # 1 categorical
    recs_cat = recommend_charts(["region"], sample_data)
    assert len(recs_cat) >= 1
    assert recs_cat[0].chart_type in ("bar", "donut")


def test_recommend_2_columns(sample_data):
    # 1 datetime + 1 numeric -> line
    recs_dt_num = recommend_charts(["order_date", "sales"], sample_data)
    assert recs_dt_num[0].chart_type == "line"

    # 1 categorical + 1 numeric -> bar
    recs_cat_num = recommend_charts(["region", "sales"], sample_data)
    assert recs_cat_num[0].chart_type == "bar"

    # 2 numeric -> scatter
    recs_2num = recommend_charts(["sales", "profit"], sample_data)
    assert recs_2num[0].chart_type == "scatter"


def test_recommend_3_columns(sample_data):
    # 1 datetime + 1 categorical + 1 numeric -> multi-line
    recs_3col = recommend_charts(["order_date", "region", "sales"], sample_data)
    assert recs_3col[0].chart_type == "line"

    # 2 categorical + 1 numeric -> grouped bar / treemap
    recs_2cat_1num = recommend_charts(["region", "customer_type", "sales"], sample_data)
    types = [r.chart_type for r in recs_2cat_1num]
    assert "bar" in types
    assert "treemap" in types
