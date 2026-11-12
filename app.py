"""PyBI Studio — entry point.

Run with:  streamlit run app.py

This file only does the app-wide setup (page config, session state, sidebar,
navigation). Each page lives in views/ and all logic lives in core/.
"""
import streamlit as st

from i18n import t
from ui.components import dataset_status, language_selector
from ui.state import init_state

st.set_page_config(page_title="PyBI Studio", layout="wide", initial_sidebar_state="expanded")
init_state()

# Load custom CSS
css_file = "assets/style.css"
try:
    with open(css_file, encoding="utf-8") as f:
        st.markdown(f"<style>{f.read()}</style>", unsafe_allow_html=True)
except Exception:
    pass

# Sidebar first: the language must be known before page titles are translated.
st.sidebar.markdown(f"<div class='app-brand'>{t('app.name')}</div>", unsafe_allow_html=True)
language_selector()

# (file, translation key, icon) — the order here is the order of the workflow.
PAGES = [
    ("views/home.py", "nav.home", ":material/home:"),
    ("views/data.py", "nav.data", ":material/database:"),
    ("views/quality.py", "nav.quality", ":material/health_and_safety:"),
    ("views/prepare.py", "nav.prepare", ":material/tune:"),
    ("views/visualize.py", "nav.visualize", ":material/bar_chart:"),
    ("views/dashboard.py", "nav.dashboard", ":material/dashboard:"),
    ("views/insights.py", "nav.insights", ":material/insights:"),
    ("views/ml.py", "nav.ml", ":material/psychology:"),
]

navigation = st.navigation(
    [
        st.Page(path, title=t(key), icon=icon, default=(i == 0), url_path=None if i == 0 else key.split(".")[1])
        for i, (path, key, icon) in enumerate(PAGES)
    ]
)

st.sidebar.divider()
dataset_status()

navigation.run()
