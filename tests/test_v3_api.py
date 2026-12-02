"""Comprehensive v3.0 FastAPI + Core integration tests."""
from __future__ import annotations

import io
import sqlite3
from pathlib import Path

from fastapi.testclient import TestClient

from backend.app import app

client = TestClient(app)


def test_sqlite_ingestion_table_switch_and_readonly_sql(tmp_path: Path):
    client.post("/api/reset")
    db_path = tmp_path / "analytics.sqlite"
    conn = sqlite3.connect(db_path)
    conn.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, region TEXT, amount REAL)")
    conn.executemany(
        "INSERT INTO orders (region, amount) VALUES (?, ?)",
        [("North", 120.0), ("South", 80.0), ("North", 200.0)],
    )
    conn.execute("CREATE TABLE customers (cid INTEGER PRIMARY KEY, tier TEXT)")
    conn.executemany("INSERT INTO customers (tier) VALUES (?)", [("Gold",), ("Silver",)])
    conn.commit()
    conn.close()

    with open(db_path, "rb") as fh:
        up = client.post("/api/data/upload", files={"file": ("analytics.sqlite", fh, "application/octet-stream")})
    assert up.status_code == 200
    meta = client.get("/api/data/metadata").json()
    assert set(meta["tables"]) == {"orders", "customers"}
    assert meta["sqlite_table"] in {"orders", "customers"}

    # Switch table
    sw = client.post("/api/data/switch-source", json={"table": "customers"})
    assert sw.status_code == 200
    assert sw.json()["rows"] == 2

    # Valid read-only SELECT query
    sql_ok = client.post(
        "/api/data/sqlite/query",
        json={"query": "SELECT region, SUM(amount) AS total_amt FROM orders GROUP BY region", "apply_as_dataset": True},
    )
    assert sql_ok.status_code == 200
    assert sql_ok.json()["total_rows"] == 2
    assert sql_ok.json()["applied"] is True

    # Write/DDL SQL must be blocked
    sql_bad = client.post(
        "/api/data/sqlite/query",
        json={"query": "DROP TABLE orders", "apply_as_dataset": False},
    )
    assert sql_bad.status_code == 400


def test_explorer_profiles_inspector_toggle_and_exports():
    client.post("/api/reset")
    assert client.post("/api/data/sample/sales").status_code == 200

    # Paginated search + sort
    prev = client.get("/api/data/preview?page=1&page_size=5&sort_by=revenue&sort_asc=false").json()
    assert len(prev["rows"]) == 5
    assert prev["filtered_rows"] == prev["total_rows"]

    # Profiles & Correlation
    prof = client.get("/api/data/profiles").json()
    assert len(prof["profiles"]) >= 5
    assert len(prof["correlation"]["columns"]) >= 2

    # Column Inspector
    insp = client.get("/api/data/inspect/revenue").json()
    assert insp["name"] == "revenue"
    assert len(insp["distribution"]["labels"]) > 0

    # Original vs Cleaned toggle + Prepare pipeline aliases
    step_f = client.post("/api/recipe/step", json={"op": "filter_rows", "params": {"column": "region", "operator": "eq", "value": "North"}})
    assert step_f.status_code == 200
    assert client.post("/api/recipe/step", json={"op": "derive_column", "params": {"col_a": "quantity", "operation": "mul", "col_b": "unit_price", "new_column": "gross_rev"}}).status_code == 200
    assert client.post("/api/recipe/step", json={"op": "extract_date_parts", "params": {"column": "order_date", "parts": ["year_month"]}}).status_code == 200
    assert client.post("/api/recipe/step", json={"op": "strip_whitespace", "params": {"column": "region", "case_mode": "title"}}).status_code == 200

    cleaned_status = client.get("/api/status").json()
    assert cleaned_status["use_cleaned"] is True
    tog = client.post("/api/data/toggle-cleaned", json={"use_cleaned": False})
    assert tog.status_code == 200
    assert tog.json()["rows"] > cleaned_status["rows"]
    client.post("/api/data/toggle-cleaned", json={"use_cleaned": True})

    # Multi-format exports
    for fmt in ("csv", "json", "xlsx", "parquet", "sqlite"):
        res = client.get(f"/api/data/export?format={fmt}")
        assert res.status_code == 200
        assert len(res.content) > 50


def test_34_charts_catalog_and_dashboard_persistence():
    client.post("/api/reset")
    client.post("/api/data/sample/sales")

    catalog = client.get("/api/charts/catalog").json()
    assert len(catalog) >= 34
    assert all("guide" in item and "importance" in item for item in catalog)

    for ctype in ("bar", "pareto", "waterfall", "regression_scatter", "donut", "violin"):
        res = client.post(
            "/api/charts/build",
            json={
                "chart_type": ctype,
                "x": "region" if ctype not in ("regression_scatter",) else "quantity",
                "y": "revenue",
                "aggregation": "sum",
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert "plotly_json" in body
        assert "table_data" in body

    # Starter dashboard + chart move / duplicate / rename
    st = client.post("/api/dashboard/starter")
    assert st.status_code == 200
    assert st.json()["charts_count"] >= 2

    assert client.post("/api/dashboard/chart/0/duplicate").status_code == 200
    assert client.patch("/api/dashboard/chart/0", json={"title": "Executive Revenue"}).status_code == 200
    assert client.post("/api/dashboard/chart/0/move?direction=1").status_code == 200

    # Export .pybi.json and re-import into fresh dashboard state
    pybi_res = client.get("/api/dashboard/export/json")
    assert pybi_res.status_code == 200
    pybi_payload = pybi_res.json()

    assert client.delete("/api/dashboard/clear").status_code == 200
    imp = client.post("/api/dashboard/import/json", json=pybi_payload)
    assert imp.status_code == 200
    assert imp.json()["charts_count"] == len(pybi_payload["charts"])

    # Dark mode HTML report export
    html_res = client.get("/api/dashboard/export/html?dark=true&accent=%2306b6d4")
    assert html_res.status_code == 200
    assert "plotly" in html_res.text.lower()


def test_ml_compare_cluster_chronological_and_batch():
    client.post("/api/reset")
    client.post("/api/data/sample/sales")

    cfg = client.get("/api/ml/config").json()
    assert cfg["ready"] is True

    # 6-model regression comparison
    cmp_res = client.post(
        "/api/ml/compare",
        json={"target_col": "revenue", "features": ["quantity", "unit_price", "discount"], "test_size": 0.2},
    )
    assert cmp_res.status_code == 200
    assert len(cmp_res.json()["models"]) == 6

    # K-Means clustering + 2D PCA
    clu = client.post(
        "/api/ml/cluster",
        json={"features": ["quantity", "unit_price", "revenue"], "k": 3},
    )
    assert clu.status_code == 200
    cbody = clu.json()
    assert cbody["k"] == 3
    assert len(cbody["elbow"]) >= 4
    assert len(cbody["projected_points"]) > 10

    # Chronological split training + batch CSV scoring
    tr = client.post(
        "/api/ml/train",
        json={
            "target_col": "revenue",
            "features": ["quantity", "unit_price", "discount"],
            "model_name": "ridge",
            "chronological": True,
            "time_column": "order_date",
        },
    )
    assert tr.status_code == 200

    csv_bytes = b"quantity,unit_price,discount\n5,20.0,0.1\n10,15.0,0.0\n"
    batch = client.post(
        "/api/ml/predict-batch",
        files={"file": ("score.csv", io.BytesIO(csv_bytes), "text/csv")},
    )
    assert batch.status_code == 200
    assert "predicted_revenue" in batch.text


def test_settings_persistence():
    orig = client.get("/api/settings").json()
    save = client.post("/api/settings", json={**orig, "mode": "dark", "accent": "Cyan"})
    assert save.status_code == 200
    stored = client.get("/api/settings").json()
    assert stored["mode"] == "dark"
    assert "accent" not in stored  # brand colours are fixed; unknown keys are dropped
    # A legacy theme name from an old settings file maps to dark mode
    assert client.post("/api/settings", json={**orig, "mode": "midnight"}).json()["settings"]["mode"] == "dark"
    # Restore original settings
    client.post("/api/settings", json=orig)
