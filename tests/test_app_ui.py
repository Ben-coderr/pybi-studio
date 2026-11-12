"""End-to-end UI checks with Streamlit's headless AppTest (no browser needed)."""
from pathlib import Path

import pytest
from streamlit.testing.v1 import AppTest

APP = str(Path(__file__).resolve().parent.parent / "app.py")  # AppTest resolves paths from the test file
PAGES = ["home", "data", "quality", "prepare", "visualize", "dashboard", "insights", "ml"]


def open_app(lang="en", page=None) -> AppTest:
    at = AppTest.from_file(APP, default_timeout=60)
    at.session_state["lang"] = lang
    at.run()
    if page:
        at.switch_page(f"views/{page}.py")
        at.run()
    return at


def load_sample(at: AppTest, name: str) -> None:
    radio = at.radio[0]
    radio.set_value(next(o for o in radio.options if o.startswith(name)))
    at.button(key="load_sample").click()
    at.run()


@pytest.mark.parametrize("lang", ["en", "fr"])
@pytest.mark.parametrize("page", PAGES)
def test_every_page_renders(page, lang):
    at = open_app(lang, None if page == "home" else page)
    assert not at.exception


@pytest.mark.parametrize("name", ["sales", "students", "sensors"])
def test_load_sample_and_explore_every_column(name):
    at = open_app(page="data")
    load_sample(at, name)
    assert not at.exception
    assert at.session_state["dataset_name"] == f"{name}.csv"
    assert {m.label for m in at.metric} >= {"Rows", "Columns", "Missing cells"}

    explorer = lambda: next(s for s in at.selectbox if s.label == "Pick a column")  # noqa: E731
    for col in explorer().options:  # covers every chart branch (numeric, date, category, id...)
        explorer().set_value(col)
        at.run()
        assert not at.exception, col


def test_type_override_reset_and_language_switch():
    at = open_app("fr", "data")
    load_sample(at, "students")
    at.session_state["column_types"] = {**at.session_state["column_types"], "age": "categorical"}
    at.run()
    assert not at.exception
    next(b for b in at.button if b.label == "Revenir aux types détectés").click()
    at.run()
    assert at.session_state["column_types"]["age"] == "numeric"
    at.session_state["lang"] = "en"
    at.run()
    assert not at.exception


def test_quality_page_with_dataset_and_apply_fix():
    at = open_app(page="data")
    load_sample(at, "sales")
    at.switch_page("views/quality.py")
    at.run()
    assert not at.exception
    metric_labels = {m.label for m in at.metric}
    assert "Dataset Health Score" in metric_labels
    assert "Completeness" in metric_labels
    assert "Uniqueness" in metric_labels

    apply_buttons = [b for b in at.button if "Apply fix" in b.label]
    assert len(apply_buttons) > 0
    apply_buttons[0].click()
    at.run()
    assert not at.exception
    assert len(at.session_state["recipe"]) == 1


def test_prepare_page_workflow():
    at = open_app(page="data")
    load_sample(at, "sales")
    at.switch_page("views/prepare.py")
    at.run()
    assert not at.exception
    metric_labels = {m.label for m in at.metric}
    assert "Original" in metric_labels
    assert "Prepared" in metric_labels
    assert "Active Steps" in metric_labels

    dedupe_btn = next((b for b in at.button if "Deduplicate" in b.label), None)
    assert dedupe_btn is not None
    dedupe_btn.click()
    at.run()
    assert not at.exception
    assert len(at.session_state["recipe"]) == 1


def test_visualize_page_recommend_and_pin():
    at = open_app(page="data")
    load_sample(at, "sales")
    at.switch_page("views/visualize.py")
    at.run()
    assert not at.exception

    rec_multiselect = at.multiselect(key="rec_cols")
    rec_multiselect.set_value(["region", "revenue"])
    at.run()
    assert not at.exception

    pin_btn = next((b for b in at.button if "Pin to Dashboard" in b.label), None)
    assert pin_btn is not None
    pin_btn.click()
    at.run()
    assert not at.exception
    assert len(at.session_state["charts"]) >= 1


def test_dashboard_page_kpi_and_export():
    at = open_app(page="data")
    load_sample(at, "sales")
    at.switch_page("views/dashboard.py")
    at.run()
    assert not at.exception

    # Add KPI via button
    add_kpi_btn = next((b for b in at.button if b.key == "btn_add_kpi"), None)
    assert add_kpi_btn is not None
    add_kpi_btn.click()
    at.run()
    assert not at.exception
    assert len(at.session_state["kpis"]) == 1

    # Check download buttons exist
    download_buttons = [b for b in at.download_button]
    assert len(download_buttons) >= 3  # JSON, HTML, CSV


def test_ml_page_training():
    at = open_app(page="data")
    load_sample(at, "students")
    at.switch_page("views/ml.py")
    at.run()
    assert not at.exception

    # Select features explicitly using valid column names from students.csv
    feat_widget = at.multiselect(key="ml_features_select")
    feat_widget.set_value(["study_hours_week", "attendance_rate"])
    at.run()
    assert not at.exception

    train_btn = next((b for b in at.button if "Train Model" in b.label), None)
    assert train_btn is not None
    train_btn.click()
    at.run()
    assert not at.exception
    assert at.session_state.get("ml_result") is not None


def test_insights_page_and_pin():
    at = open_app(page="data")
    load_sample(at, "sales")
    at.switch_page("views/insights.py")
    at.run()
    assert not at.exception

    # Find pin button
    pin_btn = next((b for b in at.button if "Pin to Dashboard" in b.label), None)
    if pin_btn:
        pin_btn.click()
        at.run()
        assert not at.exception
        assert len(at.session_state["charts"]) >= 1





