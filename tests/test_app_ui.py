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
