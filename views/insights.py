"""Insights page: automated plain-language discoveries and visual findings."""
from __future__ import annotations

import streamlit as st

from core.charts import build_chart
from core.insights import InsightCategory, discover_insights
from i18n import t
from ui.state import flash, get_profiles, get_working_df, has_data, show_flash

CATEGORY_ICONS = {
    InsightCategory.CORRELATION: "🔗",
    InsightCategory.TREND: "📈",
    InsightCategory.PARETO: "📦",
    InsightCategory.GAP: "⚡",
    InsightCategory.OUTLIER: "⚠️",
    InsightCategory.SKEWNESS: "📐",
}

st.title(f"💡 {t('insights.title')}")
st.caption(t("insights.subtitle"))
show_flash()

if not has_data():
    st.info(t("common.need_data"))
    st.stop()

df, _ = get_working_df()
if df is None or len(df) < 5:
    st.info(t("insights.empty"))
    st.stop()

profiles = get_profiles()
insights = discover_insights(df, profiles)

if not insights:
    st.info(t("insights.empty"))
else:
    for idx, ins in enumerate(insights):
        with st.container(border=True):
            col_icon, col_content, col_score = st.columns([0.08, 0.77, 0.15])
            with col_icon:
                st.markdown(f"### {CATEGORY_ICONS.get(ins.category, '💡')}")
            with col_content:
                cat_label = t(f"insights.cat.{ins.category.value}") if f"insights.cat.{ins.category.value}" in t("insights.cat.correlation") else ins.category.value.title()
                st.markdown(f"**[{cat_label}] {ins.title}**")
                st.write(ins.description)
            with col_score:
                st.markdown(f"**⭐ {ins.importance_score}/100**")

            with st.expander(f"📊 {t('insights.btn.show_chart')}"):
                fig = build_chart(ins.chart_spec, df)
                st.plotly_chart(fig, use_container_width=True, key=f"ins_chart_{idx}")

                if st.button(f"📌 {t('insights.btn.pin')}", key=f"pin_ins_{idx}"):
                    charts = st.session_state.get("charts", [])
                    charts.append(ins.chart_spec.to_dict())
                    st.session_state["charts"] = charts
                    flash(t("insights.pinned"), "success")
                    st.rerun()
