"""FastAPI endpoint verification tests for PyBI Studio backend."""
from fastapi.testclient import TestClient
import pytest

from backend.app import app

client = TestClient(app)


def test_api_status_initial():
    client.post("/api/reset")
    resp = client.get("/api/status")
    assert resp.status_code == 200
    data = resp.json()
    assert data["has_data"] is False


def test_api_load_sample_sales():
    resp = client.post("/api/data/sample/sales")
    assert resp.status_code == 200
    data = resp.json()
    assert data["success"] is True
    assert data["dataset_name"] == "sales.csv"
    assert data["rows"] >= 1000

    # Status check
    st_resp = client.get("/api/status")
    assert st_resp.json()["has_data"] is True


def test_api_data_preview_and_schema():
    prev_resp = client.get("/api/data/preview?limit=10")
    assert prev_resp.status_code == 200
    pdata = prev_resp.json()
    assert len(pdata["rows"]) == 10
    assert "region" in pdata["columns"]

    schema_resp = client.get("/api/data/schema")
    assert schema_resp.status_code == 200
    schema = schema_resp.json()
    col_names = [c["name"] for c in schema]
    assert "region" in col_names
    assert "revenue" in col_names


def test_api_quality_report():
    q_resp = client.get("/api/quality")
    assert q_resp.status_code == 200
    q = q_resp.json()
    assert 0 <= q["health_score"] <= 100
    assert "suggestions" in q
    assert len(q["column_details"]) > 0


def test_api_recipe_workflow():
    # Add drop_duplicates step
    step_resp = client.post("/api/recipe/step", json={
        "op": "drop_duplicates",
        "params": {},
        "description": "Remove duplicate rows",
    })
    assert step_resp.status_code == 200
    assert step_resp.json()["success"] is True

    # Get timeline
    t_resp = client.get("/api/recipe")
    assert t_resp.status_code == 200
    assert len(t_resp.json()["steps"]) == 1


def test_api_charts_and_recommender():
    rec_resp = client.post("/api/charts/recommend", json={"columns": ["region", "revenue"]})
    assert rec_resp.status_code == 200
    recs = rec_resp.json()
    assert len(recs) > 0
    top_rec = recs[0]
    assert "plotly_json" in top_rec

    # Build chart directly
    build_resp = client.post("/api/charts/build", json=top_rec["spec"])
    assert build_resp.status_code == 200
    assert "plotly_json" in build_resp.json()


def test_api_nlq_query():
    nlq_resp = client.post("/api/charts/nlq", json={"query": "average revenue by region"})
    assert nlq_resp.status_code == 200
    res = nlq_resp.json()
    assert res["success"] is True
    assert "plotly_json" in res


def test_api_dashboard_kpis_and_export():
    kpi_resp = client.post("/api/dashboard/kpi", json={
        "title": "Total Revenue",
        "column": "revenue",
        "agg": "sum",
        "format_str": "currency",
        "prefix": "$",
    })
    assert kpi_resp.status_code == 200

    dash_resp = client.get("/api/dashboard")
    assert dash_resp.status_code == 200
    ddata = dash_resp.json()
    assert len(ddata["kpis"]) == 1
    assert ddata["kpis"][0]["title"] == "Total Revenue"

    # Export HTML
    html_resp = client.get("/api/dashboard/export/html")
    assert html_resp.status_code == 200
    assert "Plotly" in html_resp.text or "dashboard" in html_resp.text.lower()


def test_api_insights():
    ins_resp = client.get("/api/insights")
    assert ins_resp.status_code == 200
    insights = ins_resp.json()
    assert isinstance(insights, list)
    if insights:
        assert "plotly_json" in insights[0]
        assert "importance" in insights[0]


def test_api_ml_train_and_predict():
    # Load students dataset for ML test
    client.post("/api/data/sample/students")
    train_resp = client.post("/api/ml/train", json={
        "target_col": "final_score",
        "features": ["study_hours_week", "attendance_rate", "past_failures"],
        "model_name": "random_forest",
    })
    assert train_resp.status_code == 200
    res = train_resp.json()
    assert res["success"] is True
    assert res["task_type"] == "regression"
    assert "r2" in res["metrics"]
    assert "study_hours_week" in res["feature_importances"]

    # Predict single
    pred_resp = client.post("/api/ml/predict", json={
        "inputs": {
            "study_hours_week": 15.0,
            "attendance_rate": 90.0,
            "past_failures": 0,
        }
    })
    assert pred_resp.status_code == 200
    assert pred_resp.json()["success"] is True
    assert isinstance(pred_resp.json()["prediction"], (int, float))


def test_api_apply_quality_suggestions():
    # Load sales dataset which has missing satisfaction, outliers, and duplicates
    client.post("/api/data/sample/sales")
    q_resp = client.get("/api/quality")
    assert q_resp.status_code == 200
    suggestions = q_resp.json().get("suggestions", [])
    assert len(suggestions) > 0

    # Apply the first suggestion using the new format
    s = suggestions[0]
    action = s.get("action_params", {})
    op = action.get("op", s.get("action_type", "drop_na"))
    raw_params = action.get("params", action)
    params = {k: v for k, v in raw_params.items() if k not in ("op", "description")}

    resp = client.post("/api/recipe/step", json={
        "op": op,
        "params": params,
        "description": s.get("title", f"Apply {op}"),
    })
    assert resp.status_code == 200
    data = resp.json()
    assert data["success"] is True
    assert "step" in data
    assert data["rows"] > 0
