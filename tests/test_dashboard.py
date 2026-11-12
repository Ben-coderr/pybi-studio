"""Unit tests for core/filters.py, core/kpis.py, core/dashboard.py, and core/report.py."""
import pandas as pd
import pytest

from core.charts import ChartSpec
from core.dashboard import DashboardSpec
from core.filters import FilterSpec, apply_filters
from core.kpis import KPISpec, compute_kpi
from core.recipe import Recipe
from core.report import generate_html_report


@pytest.fixture
def df_test():
    return pd.DataFrame({
        "order_id": [101, 102, 103, 104, 105],
        "category": ["Office", "Tech", "Office", "Furniture", "Tech"],
        "amount": [50.0, 150.0, 75.0, 300.0, 200.0],
        "order_date": pd.to_datetime(["2024-01-10", "2024-01-20", "2024-02-05", "2024-02-15", "2024-03-01"]),
    })


def test_apply_filters(df_test):
    # Categorical multiselect
    f_cat = FilterSpec(column="category", filter_type="categorical_multiselect", value=["Tech", "Office"])
    res1 = apply_filters(df_test, [f_cat])
    assert len(res1) == 4
    assert "Furniture" not in res1["category"].values

    # Numeric range
    f_num = FilterSpec(column="amount", filter_type="numeric_range", value=(100.0, 250.0))
    res2 = apply_filters(df_test, [f_num])
    assert len(res2) == 2  # 150.0 and 200.0

    # Combined filters
    res3 = apply_filters(df_test, [f_cat, f_num])
    assert len(res3) == 2  # both 150 and 200 are Tech (part of f_cat)

    # Date range
    f_date = FilterSpec(column="order_date", filter_type="date_range", value=("2024-02-01", "2024-02-28"))
    res4 = apply_filters(df_test, [f_date])
    assert len(res4) == 2  # 2024-02-05 and 2024-02-15


def test_compute_kpi(df_test):
    # Sum currency
    kpi_sum = KPISpec(title="Total Revenue", column="amount", agg="sum", format_str="currency", prefix="$")
    res_sum = compute_kpi(kpi_sum, df_test)
    assert res_sum.value == 775.0
    assert "$775.00" in res_sum.formatted_value

    # Mean
    kpi_mean = KPISpec(title="Average Order", column="amount", agg="mean", format_str="number")
    res_mean = compute_kpi(kpi_mean, df_test)
    assert res_mean.value == 155.0

    # Distinct
    kpi_dist = KPISpec(title="Distinct Categories", column="category", agg="distinct", format_str="integer")
    res_dist = compute_kpi(kpi_dist, df_test)
    assert res_dist.value == 3
    assert res_dist.formatted_value == "3"

    # Count
    kpi_cnt = KPISpec(title="Total Orders", column="order_id", agg="count", format_str="integer")
    res_cnt = compute_kpi(kpi_cnt, df_test)
    assert res_cnt.value == 5


def test_dashboard_spec_serialization():
    recipe = Recipe()
    recipe.add_step("drop_duplicates", {})

    dash = DashboardSpec(
        name="Sales Executive Overview",
        kpis=[KPISpec(title="Total", column="amount", agg="sum")],
        charts=[ChartSpec(chart_type="bar", x="category", y="amount", aggregation="sum")],
        filters=[FilterSpec(column="category", filter_type="categorical_multiselect", value=["Tech"])],
        recipe=recipe,
    )

    as_json = dash.to_json()
    reloaded = DashboardSpec.from_json(as_json)

    assert reloaded.name == "Sales Executive Overview"
    assert len(reloaded.kpis) == 1
    assert len(reloaded.charts) == 1
    assert len(reloaded.filters) == 1
    assert len(reloaded.recipe) == 1


def test_html_report_generation(df_test):
    dash = DashboardSpec(
        name="Test Report",
        kpis=[KPISpec(title="Sales", column="amount", agg="sum", format_str="currency", prefix="$")],
        charts=[ChartSpec(chart_type="bar", x="category", y="amount", aggregation="sum")],
    )
    html = generate_html_report(dash, df_test, dataset_name="Orders.csv")
    assert "<!DOCTYPE html>" in html
    assert "Test Report" in html
    assert "Orders.csv" in html
    assert "$775.00" in html
    assert "plotly" in html.lower()
