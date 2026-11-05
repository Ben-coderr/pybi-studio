"""Home page: what the app does and the workflow it follows."""
import streamlit as st

from i18n import t

st.title(t("home.title"))
st.markdown(f"#### {t('app.tagline')}")
st.write(t("home.intro"))

st.subheader(t("home.workflow"))
STEPS = [
    ("📥", "nav.data", "home.step.data"),
    ("🩺", "nav.quality", "home.step.quality"),
    ("🧹", "nav.prepare", "home.step.prepare"),
    ("📊", "nav.visualize", "home.step.visualize"),
    ("🧭", "nav.dashboard", "home.step.dashboard"),
    ("💡", "nav.insights", "home.step.insights"),
    ("🤖", "nav.ml", "home.step.ml"),
]
# Two rows of cards: 4 + 3
for row in (STEPS[:4], STEPS[4:]):
    cols = st.columns(4)
    for col, (icon, title_key, text_key) in zip(cols, row):
        with col.container(border=True):
            st.markdown(f"### {icon}")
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
