"""PyBI Studio — entry point.

Run with:  streamlit run app.py

This file only does the app-wide setup (page config, session state, sidebar,
navigation). Each page lives in views/ and all logic lives in core/.
"""
import streamlit as st

from i18n import t
from ui.components import dataset_status, language_selector
from ui.state import init_state

st.set_page_config(page_title="PyBI Studio", page_icon="📊", layout="wide")
init_state()

# Load custom CSS
css_file = "assets/style.css"
try:
    with open(css_file, encoding="utf-8") as f:
        st.markdown(f"<style>{f.read()}</style>", unsafe_allow_html=True)
except Exception:
    pass

# Sidebar first: the language must be known before page titles are translated.
st.sidebar.title(f"📊 {t('app.name')}")
language_selector()

# (file, translation key, icon) — the order here is the order of the workflow.
PAGES = [
    ("views/home.py", "nav.home", "🏠"),
    ("views/data.py", "nav.data", "📥"),
    ("views/quality.py", "nav.quality", "🩺"),
    ("views/prepare.py", "nav.prepare", "🧹"),
    ("views/visualize.py", "nav.visualize", "📊"),
    ("views/dashboard.py", "nav.dashboard", "🧭"),
    ("views/insights.py", "nav.insights", "💡"),
    ("views/ml.py", "nav.ml", "🤖"),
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
