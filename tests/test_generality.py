"""End-to-end generality verification test suite.

Proves the core requirement from the course brief:
"Work with different datasets (business, education, engineering) without changes to source code."

Executes the full pipeline across 4 distinct domains:
1. Business: sample_data/sales.csv (~2,000 orders)
2. Education: sample_data/students.csv (1,000 students)
3. Engineering: sample_data/sensors.csv (~5,800 hourly machine readings)
4. Healthcare: dynamic clinical trial dataset (patient vitals, medication, outcomes)

Pipeline verified on every dataset:
  Load -> Profile -> Quality Score -> Preparation Recipe ->
  Chart Recommendation & Render -> Dashboard & HTML Report ->
  Auto-Insights Discovery -> Machine Learning Model Training & Evaluation
"""
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from core.charts import build_chart
from core.dashboard import DashboardSpec
from core.filters import FilterSpec, apply_filters
from core.insights import discover_insights
from core.kpis import KPISpec, compute_kpi
from core.loader import load_file
from core.ml import detect_task, recommend_features, train_model
from core.profiler import apply_types, profile_dataframe
from core.quality import assess_quality
from core.recipe import Recipe
from core.report import generate_html_report

SAMPLE_DIR = Path(__file__).resolve().parent.parent / "sample_data"


def get_healthcare_dataset() -> bytes:
    """Generate a synthetic 4th domain dataset (Healthcare / Clinical)."""
    np.random.seed(42)
    n = 300
    df = pd.DataFrame({
        "patient_id": [f"PT-{i:04d}" for i in range(1, n + 1)],
        "admission_date": pd.date_range("2024-01-01", periods=n, freq="12h").strftime("%Y-%m-%d"),
        "department": np.random.choice(["Cardiology", "Neurology", "Oncology", "Pediatrics"], n),
        "age": np.random.randint(18, 90, n),
        "blood_pressure": np.random.uniform(90.0, 180.0, n).round(1),
        "cholesterol": np.random.uniform(150.0, 300.0, n).round(1),
        "smoker": np.random.choice(["Yes", "No"], n, p=[0.3, 0.7]),
        "stay_days": np.random.randint(1, 20, n),
        "recovery_status": np.random.choice(["Recovered", "Ongoing", "Critical"], n, p=[0.7, 0.2, 0.1]),
    })
    return df.to_csv(index=False).encode("utf-8")


@pytest.mark.parametrize(
    "domain, filename, is_synthetic_func, target_col",
    [
        ("Business", "sales.csv", None, "revenue"),
        ("Education", "students.csv", None, "final_score"),
        ("Engineering", "sensors.csv", None, "failure"),
        ("Healthcare", "patients.csv", get_healthcare_dataset, "recovery_status"),
    ],
)
def test_full_pipeline_generality(domain, filename, is_synthetic_func, target_col):
    # ----------------------------------------------------------------------- #
    # 1. Loader & Sniffing
    # ----------------------------------------------------------------------- #
    if is_synthetic_func:
        raw_bytes = is_synthetic_func()
    else:
        raw_bytes = (SAMPLE_DIR / filename).read_bytes()

    raw_df, load_report = load_file(raw_bytes, filename)
    assert raw_df is not None
    assert len(raw_df) > 50
    assert raw_df.shape[1] >= 5

    # ----------------------------------------------------------------------- #
    # 2. Semantic Profiling & Type Application
    # ----------------------------------------------------------------------- #
    profiles = profile_dataframe(raw_df)
    assert len(profiles) == raw_df.shape[1]
    col_types = {p.name: p.sem_type.value for p in profiles}
    date_formats = {p.name: p.date_format for p in profiles}
    typed_df, failures = apply_types(raw_df, col_types, date_formats)
    assert typed_df is not None

    # ----------------------------------------------------------------------- #
    # 3. Quality Assessment & Health Score
    # ----------------------------------------------------------------------- #
    quality_report = assess_quality(typed_df, profiles, failures)
    assert 0 <= quality_report.health_score <= 100
    assert quality_report.completeness_score >= 0
    assert quality_report.uniqueness_score >= 0
    assert quality_report.validity_score >= 0

    # ----------------------------------------------------------------------- #
    # 4. Preparation Recipe Replay
    # ----------------------------------------------------------------------- #
    recipe = Recipe()
    recipe.add_step("drop_duplicates", {})
    # If any column has missing values, add fill_na step
    cols_with_na = [col for col in typed_df.columns if typed_df[col].isna().sum() > 0]
    if cols_with_na:
        target_na_col = cols_with_na[0]
        recipe.add_step("fill_na", {"column": target_na_col, "strategy": "mode"})

    prepared_df, results = recipe.apply(typed_df)
    assert prepared_df is not None
    assert all(r.success for r in results)
    assert len(prepared_df) <= len(typed_df)

    # ----------------------------------------------------------------------- #
    # 5. Chart Recommendation & Building
    # ----------------------------------------------------------------------- #
    from core.recommender import recommend_charts

    sample_cols = list(prepared_df.columns[:2])
    recs = recommend_charts(sample_cols, prepared_df, profiles)
    assert len(recs) > 0
    best_chart_spec = recs[0].spec
    fig = build_chart(best_chart_spec, prepared_df)
    assert fig is not None

    # ----------------------------------------------------------------------- #
    # 6. Dashboard & Standalone HTML Report Export
    # ----------------------------------------------------------------------- #
    num_cols = [c for c in prepared_df.columns if pd.api.types.is_numeric_dtype(prepared_df[c])]
    kpi_col = num_cols[0] if num_cols else prepared_df.columns[0]
    kpi_spec = KPISpec(title=f"Total {kpi_col}", column=kpi_col, agg="count" if not num_cols else "mean")
    kpi_res = compute_kpi(kpi_spec, prepared_df)
    assert kpi_res.formatted_value != "—"

    dashboard = DashboardSpec(
        name=f"{domain} Executive Dashboard",
        kpis=[kpi_spec],
        charts=[best_chart_spec],
        recipe=recipe,
    )
    # Verify JSON serialization & replay
    dash_json = dashboard.to_json()
    reloaded_dash = DashboardSpec.from_json(dash_json)
    assert reloaded_dash.name == dashboard.name

    # Verify HTML report generation
    html_report = generate_html_report(dashboard, prepared_df, dataset_name=filename)
    assert "<!DOCTYPE html>" in html_report
    assert domain in html_report

    # ----------------------------------------------------------------------- #
    # 7. Automated Insights Discovery
    # ----------------------------------------------------------------------- #
    insights = discover_insights(prepared_df, profiles)
    assert isinstance(insights, list)

    # ----------------------------------------------------------------------- #
    # 8. Machine Learning Training & Evaluation
    # ----------------------------------------------------------------------- #
    if target_col in prepared_df.columns:
        task = detect_task(target_col, prepared_df, col_types.get(target_col))
        features = recommend_features(target_col, prepared_df, profiles)
        if features:
            ml_result = train_model(
                df=prepared_df,
                target_col=target_col,
                feature_cols=features[:4],
                task_type=task,
                model_name="decision_tree",
            )
            assert ml_result.metrics is not None
            assert len(ml_result.feature_importances) > 0
            assert len(ml_result.plain_language_takeaway) > 0
