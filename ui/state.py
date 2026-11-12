"""Central place for everything stored in st.session_state.

Streamlit re-runs the whole script on every click, so anything that must survive
between interactions (the loaded data, the cleaning recipe, the dashboard...)
lives in session_state. Declaring all keys here keeps that state explicit and
avoids typos scattered across pages.

Data flow:  raw_df --(column_types)--> typed df --(recipe, day 4)--> working df
"""
from __future__ import annotations

from typing import Any

import pandas as pd
import streamlit as st

from core.loader import LoadReport
from core.profiler import ColumnProfile, apply_types, profile_dataframe
from core.recipe import Recipe, Step, StepExecutionResult
from i18n import DEFAULT_LANG

# key -> factory for its default value (factories avoid sharing mutable objects)
DEFAULTS: dict[str, Any] = {
    "lang": lambda: DEFAULT_LANG,
    "dataset_id": lambda: 0,  # incremented on every load -> cache key
    "dataset_name": lambda: None,  # str | None
    "raw_df": lambda: None,  # DataFrame exactly as loaded from the file
    "load_report": lambda: None,  # LoadReport: what the loader detected
    "profiles": lambda: [],  # list[ColumnProfile] detected at load time
    "column_types": lambda: {},  # column -> semantic type (user can override)
    "recipe": lambda: [],  # list of cleaning steps (day 4)
    "charts": lambda: [],  # chart specs added to the dashboard (day 6)
    "kpis": lambda: [],  # KPI specs (day 8)
    "filters": lambda: [],  # global filter specs (day 8)
    "flash": lambda: None,  # one-shot message shown after a rerun
}
DERIVED_KEYS = ("recipe", "charts", "kpis", "filters")


def init_state() -> None:
    """Create any missing session keys with their default values."""
    for key, factory in DEFAULTS.items():
        if key not in st.session_state:
            st.session_state[key] = factory()


def set_dataset(name: str, df: pd.DataFrame, report: LoadReport) -> None:
    """Register a newly loaded dataset and reset everything derived from the old one."""
    profiles = profile_dataframe(df)
    st.session_state.update(
        dataset_id=st.session_state["dataset_id"] + 1,
        dataset_name=name,
        raw_df=df,
        load_report=report,
        profiles=profiles,
        column_types={p.name: p.sem_type.value for p in profiles},
    )
    for key in DERIVED_KEYS:
        st.session_state[key] = DEFAULTS[key]()


def get_raw_df() -> pd.DataFrame | None:
    return st.session_state.get("raw_df")


def has_data() -> bool:
    return get_raw_df() is not None


def get_profiles() -> list[ColumnProfile]:
    return st.session_state["profiles"]


@st.cache_data(show_spinner=False, max_entries=8)
def _typed(_df: pd.DataFrame, dataset_id: int, types: tuple, date_formats: tuple) -> tuple[pd.DataFrame, dict]:
    # Arguments starting with "_" are not hashed by Streamlit: the cache key is
    # (dataset_id, types, date_formats), which is cheap and changes exactly
    # when the result must change.
    return apply_types(_df, dict(types), dict(date_formats))


def get_typed_df() -> tuple[pd.DataFrame | None, dict[str, int]]:
    """Raw data converted to the current column types, plus conversion failures."""
    df = get_raw_df()
    if df is None:
        return None, {}
    date_formats = tuple((p.name, p.date_format) for p in get_profiles())
    return _typed(df, st.session_state["dataset_id"], tuple(st.session_state["column_types"].items()), date_formats)


def get_recipe() -> Recipe:
    """Retrieve the current cleaning recipe, normalizing legacy dict items."""
    raw = st.session_state.get("recipe", [])
    if isinstance(raw, Recipe):
        return raw

    steps: list[Step] = []
    for item in raw:
        if isinstance(item, Step):
            steps.append(item)
        elif isinstance(item, dict):
            if "op" in item and "params" not in item:
                op = item["op"]
                params = {k: v for k, v in item.items() if k != "op"}
                steps.append(Step(op=op, params=params))
            else:
                steps.append(Step.from_dict(item))
    recipe = Recipe(steps=steps)
    st.session_state["recipe"] = recipe
    return recipe


def set_recipe(recipe: Recipe) -> None:
    st.session_state["recipe"] = recipe


def get_working_df() -> tuple[pd.DataFrame | None, list[StepExecutionResult]]:
    """Typed data with the active cleaning recipe applied."""
    typed_df, _ = get_typed_df()
    if typed_df is None:
        return None, []
    recipe = get_recipe()
    return recipe.apply(typed_df)


def flash(message: str, kind: str = "success") -> None:
    """Queue a message to display after st.rerun()."""
    st.session_state["flash"] = (kind, message)


def show_flash() -> None:
    if st.session_state.get("flash"):
        kind, message = st.session_state.pop("flash")
        getattr(st, kind)(message)
