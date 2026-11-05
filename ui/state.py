"""Central place for everything stored in st.session_state.

Streamlit re-runs the whole script on every click, so anything that must survive
between interactions (the loaded data, the cleaning recipe, the dashboard...)
lives in session_state. Declaring all keys here keeps that state explicit and
avoids typos scattered across pages.
"""
from __future__ import annotations

from typing import Any

import pandas as pd
import streamlit as st

from i18n import DEFAULT_LANG

# key -> factory for its default value (factories avoid sharing mutable objects)
DEFAULTS: dict[str, Any] = {
    "lang": lambda: DEFAULT_LANG,
    "dataset_name": lambda: None,  # str | None
    "raw_df": lambda: None,  # DataFrame as loaded from the file
    "recipe": lambda: [],  # list of cleaning steps (day 4)
    "charts": lambda: [],  # chart specs added to the dashboard (day 6)
    "kpis": lambda: [],  # KPI specs (day 8)
    "filters": lambda: [],  # global filter specs (day 8)
}


def init_state() -> None:
    """Create any missing session keys with their default values."""
    for key, factory in DEFAULTS.items():
        if key not in st.session_state:
            st.session_state[key] = factory()


def set_dataset(name: str, df: pd.DataFrame) -> None:
    """Register a newly loaded dataset and reset everything derived from the old one."""
    st.session_state["dataset_name"] = name
    st.session_state["raw_df"] = df
    for key in ("recipe", "charts", "kpis", "filters"):
        st.session_state[key] = DEFAULTS[key]()


def get_raw_df() -> pd.DataFrame | None:
    return st.session_state.get("raw_df")


def has_data() -> bool:
    return get_raw_df() is not None
