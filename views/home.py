"""Home page: what the app does and the workflow it follows."""
import streamlit as st

from i18n import t

st.title(t("home.title"))
st.markdown(f"#### {t('app.tagline')}")
st.write(t("home.intro"))

st.subheader(t("home.workflow"))
STEPS = [
    ("01", "nav.data", "home.step.data"),
    ("02", "nav.quality", "home.step.quality"),
    ("03", "nav.prepare", "home.step.prepare"),
    ("04", "nav.visualize", "home.step.visualize"),
    ("05", "nav.dashboard", "home.step.dashboard"),
    ("06", "nav.insights", "home.step.insights"),
    ("07", "nav.ml", "home.step.ml"),
]
# Two rows of cards: 4 + 3
for row in (STEPS[:4], STEPS[4:]):
    cols = st.columns(4)
    for col, (step_num, title_key, text_key) in zip(cols, row):
        with col.container(border=True):
            st.markdown(f"<span class='step-badge'>{step_num}</span>", unsafe_allow_html=True)
            st.markdown(f"**{t(title_key)}**")
            st.caption(t(text_key))

st.subheader(t("home.samples"))
st.markdown(
    "\n".join(
        f"- **{name}** — {t(f'home.sample.{key}')}"
        for key, name in [("sales", "sales.csv"), ("students", "students.csv"), ("sensors", "sensors.csv")]
    )
)

st.success(t("home.get_started"))
