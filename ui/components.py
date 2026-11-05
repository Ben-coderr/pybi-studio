"""Reusable UI pieces shared by several pages."""
from __future__ import annotations

import streamlit as st

from i18n import SUPPORTED_LANGS, t
from ui.state import get_raw_df


def language_selector() -> None:
    """FR/EN toggle. Bound to session_state['lang'] through the widget key."""
    st.sidebar.selectbox(
        t("sidebar.language"),
        options=list(SUPPORTED_LANGS),
        format_func=SUPPORTED_LANGS.get,
        key="lang",
    )


def dataset_status() -> None:
    """Small sidebar card showing which dataset is loaded."""
    st.sidebar.markdown(f"**{t('sidebar.dataset')}**")
    df = get_raw_df()
    if df is None:
        st.sidebar.caption(t("sidebar.no_dataset"))
    else:
        st.sidebar.markdown(
            t("sidebar.dataset_info", name=st.session_state["dataset_name"], rows=len(df), cols=df.shape[1])
        )


def coming_soon(title_key: str, day: int) -> None:
    """Placeholder used by pages that are not implemented yet."""
    st.title(t(title_key))
    st.info(t("common.coming_soon", day=day))
