"""Regression tests for bugs found in the December 2026 audit.

Each test asserts the *behaviour* (not just HTTP 200), so a silent failure is caught.
"""
from __future__ import annotations

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from backend.app import app
from core.charts import ChartSpec, bucket_dates, build_chart
from core.filters import FilterError, FilterSpec, validate_filters
from core.profiler import to_numeric_like
from core.recommender import suggest_measure
from core.profiler import profile_dataframe
from core.transforms import TransformError, derive_column, drop_na

client = TestClient(app)

CSV = (
    "Unit Price,region,ventes,order_date\n"
    "10.5,North,100,2024-01-01\n"
    "20.0,South,200,2024-01-02\n"
    "30.0,North,,2024-01-03\n"
    "40.0,East,400,2024-01-04\n"
)


def _upload(name: str = "données.csv", text: str = CSV) -> None:
    client.post("/api/reset")
    res = client.post("/api/data/upload", files={"file": (name, text.encode(), "text/csv")})
    assert res.status_code == 200, res.text


# ---------- number parsing ----------

@pytest.mark.parametrize(
    "raw, expected",
    [
        (["1.234,56"], [1234.56]),
        (["1,234.56"], [1234.56]),
        (["3,5", "2,25"], [3.5, 2.25]),
        (["1,234", "12,500"], [1234, 12500]),
        (["1 200,50"], [1200.5]),
        (["1.234.567"], [1234567]),
    ],
)
def test_number_parsing_handles_thousands_and_decimal_separators(raw, expected):
    assert to_numeric_like(pd.Series(raw)).tolist() == pytest.approx(expected)


# ---------- transforms ----------

def test_formula_exponent_cannot_hang_server():
    df = pd.DataFrame({"a": [1, 2]})
    for formula in ("9**9**9**9", "a**a", "2**100"):
        with pytest.raises(TransformError):
            derive_column(df, "z", formula)
    assert derive_column(df, "z", "a ** 2")["z"].tolist() == [1, 4]


def test_formula_supports_column_names_with_spaces():
    df = pd.DataFrame({"Unit Price": [2.0, 3.0]})
    assert derive_column(df, "z", "`Unit Price` * 2")["z"].tolist() == [4.0, 6.0]


def test_drop_na_unknown_column_is_an_error_not_a_full_table_drop():
    df = pd.DataFrame({"a": [1, None], "b": [None, 2]})
    with pytest.raises(TransformError):
        drop_na(df, columns=["typo"])


# ---------- recipe API ----------

def test_failed_recipe_step_is_rejected_not_reported_as_success():
    _upload()
    bad = client.post("/api/recipe/step", json={"op": "derive_column", "params": {"new_column": "z", "formula": "missing_col * 2"}})
    assert bad.status_code == 400
    assert client.get("/api/recipe").json()["steps"] == []


def test_math_op_on_column_with_space_works():
    _upload()
    res = client.post(
        "/api/recipe/step",
        json={"op": "math_op", "params": {"col_a": "Unit Price", "op": "*", "col_b": "2", "new_col": "double"}},
    )
    assert res.status_code == 200, res.text
    names = [c["name"] for c in client.get("/api/data/schema").json()]
    assert "double" in names


def test_type_override_survives_recipe_steps():
    _upload()
    assert client.post("/api/data/schema/override", json={"column": "ventes", "target_type": "categorical"}).status_code == 200
    client.post("/api/recipe/step", json={"op": "drop_duplicates", "params": {}})
    types = {c["name"]: c["sem_type"] for c in client.get("/api/data/schema").json()}
    assert types["ventes"] == "categorical"


# ---------- exports, report, filters, charts ----------

def test_exports_work_with_non_ascii_dataset_name():
    _upload("données.csv")
    for url in ("/api/data/export?format=csv", "/api/dashboard/export/json"):
        res = client.get(url)
        assert res.status_code == 200, url
        assert "filename*=UTF-8''" in res.headers["content-disposition"]


def test_html_report_escapes_user_content():
    _upload("<img src=x onerror=alert(1)>.csv")
    client.post("/api/dashboard/kpi", json={"title": "<script>alert(2)</script>", "column": "(rows)", "agg": "count"})
    html = client.get("/api/dashboard/export/html", params={"accent": "red}</style><script>alert(3)</script>"}).text
    assert "<script>alert" not in html
    assert "<img src=x" not in html


def test_invalid_filter_is_rejected_and_dashboard_keeps_working():
    _upload()
    res = client.post("/api/dashboard/filters", json=[{"column": "ventes", "filter_type": "numeric_range", "value": ["abc", ""]}])
    assert res.status_code == 400
    assert client.get("/api/dashboard").status_code == 200
    assert client.get("/api/dashboard/export/csv").status_code == 200


def test_date_filter_on_timezone_aware_column():
    df = pd.DataFrame({"t": pd.to_datetime(["2024-01-01T10:00:00+01:00", "2024-02-01T10:00:00+01:00"], utc=True)})
    validate_filters(df, [FilterSpec(column="t", filter_type="date_range", value=["2024-01-15", ""])])
    with pytest.raises(FilterError):
        validate_filters(df, [FilterSpec(column="t", filter_type="date_range", value=["not a date", ""])])


def test_chart_with_same_column_for_x_and_y_does_not_crash():
    df = pd.DataFrame({"a": [1, 1, 2], "b": ["x", "y", "x"]})
    build_chart(ChartSpec(chart_type="bar", x="a", y="a", aggregation="sum"), df)
    build_chart(ChartSpec(chart_type="bar", x="b", y="a", color="a", aggregation="sum"), df)


# ---------- smart defaults ----------

def test_dates_are_bucketed_for_long_time_series():
    s = pd.Series(pd.date_range("2023-01-01", periods=730, freq="D"))
    assert bucket_dates(s).nunique() <= 60


def test_default_measure_sums_revenue_and_never_sums_prices():
    df = pd.DataFrame({"unit_price": [1.0, 2.0, 3.0], "revenue": [10.0, 20.0, 30.0]})
    assert suggest_measure(df, profile_dataframe(df)) == ("revenue", "sum")
    only_price = df[["unit_price"]]
    assert suggest_measure(only_price, profile_dataframe(only_price)) == ("unit_price", "mean")


def test_starter_dashboard_on_sales_uses_revenue():
    client.post("/api/reset")
    client.post("/api/data/sample/sales")
    client.post("/api/dashboard/starter")
    dash = client.get("/api/dashboard").json()
    titles = [k.get("title", "") for k in dash.get("kpis", [])]
    assert any("revenue" in t for t in titles)
    assert not any("Total unit_price" in t for t in titles)


# ---------- quality: outliers on skewed data ----------

def test_skewed_prices_are_not_flagged_as_outliers_but_real_anomaly_is():
    import numpy as np

    from core.quality import calculate_iqr_outliers

    rng = np.random.default_rng(0)
    prices = pd.Series(np.exp(rng.normal(4, 1, 2000)))  # log-normal: long natural right tail
    n_plain_tukey = ((prices > prices.quantile(0.75) + 1.5 * (prices.quantile(0.75) - prices.quantile(0.25)))).sum()
    assert n_plain_tukey > 100  # plain Tukey would cry wolf
    n, _ = calculate_iqr_outliers(prices)
    assert n < 20
    with_error = pd.concat([prices, pd.Series([prices.max() * 50])], ignore_index=True)
    n2, (_, upper) = calculate_iqr_outliers(with_error)
    assert n2 >= 1 and with_error.max() > upper


def test_outlier_lower_bound_never_below_data():
    from core.quality import calculate_iqr_outliers

    _, (lower, _) = calculate_iqr_outliers(pd.Series([5.0, 6, 7, 8, 9, 10, 11, 400]))
    assert lower >= 5.0
