"""Quality page: assess dataset health, view missingness, and apply recommended fixes."""
from __future__ import annotations

import pandas as pd
import plotly.express as px
import streamlit as st

from core.profiler import SemType
from core.quality import assess_quality
from i18n import t
from ui.state import flash, get_profiles, get_typed_df, has_data, show_flash

TYPE_ICONS = {
    "numeric": "🔢",
    "categorical": "🏷️",
    "datetime": "📅",
    "boolean": "✅",
    "id": "🆔",
    "text": "📝",
}
SEVERITY_ICONS = {"high": "🔴", "medium": "🟡", "low": "🔵"}


st.title(f"🩺 {t('quality.title')}")
st.caption(t("quality.subtitle"))
show_flash()

if not has_data():
    st.info(t("common.need_data"))
    st.stop()

df, failures = get_typed_df()
if df is None:
    st.info(t("common.need_data"))
    st.stop()

profiles = get_profiles()
report = assess_quality(df, profiles, failures)

# --------------------------------------------------------------------------- #
# 1. Health Score & Sub-scores
# --------------------------------------------------------------------------- #
score = report.health_score
if score >= 80:
    badge = "🟢"
elif score >= 50:
    badge = "🟡"
else:
    badge = "🔴"

col_score, col_comp, col_uniq, col_valid, col_cons = st.columns(5)
with col_score:
    with st.container(border=True):
        st.metric(
            t("quality.score.title"),
            f"{badge} {score}/100",
            help=t("quality.score.help"),
        )
with col_comp:
    with st.container(border=True):
        st.metric(t("quality.score.completeness"), f"{report.completeness_score}%")
with col_uniq:
    with st.container(border=True):
        st.metric(t("quality.score.uniqueness"), f"{report.uniqueness_score}%")
with col_valid:
    with st.container(border=True):
        st.metric(t("quality.score.validity"), f"{report.validity_score}%")
with col_cons:
    with st.container(border=True):
        st.metric(t("quality.score.consistency"), f"{report.consistency_score}%")

st.divider()

# --------------------------------------------------------------------------- #
# 2. Missing Values Overview
# --------------------------------------------------------------------------- #
st.subheader(f"📊 {t('quality.heatmap.title')}")

cols_with_missing = [c for c in report.columns.values() if c.n_missing > 0]
if not cols_with_missing:
    st.success(t("quality.heatmap.no_missing"))
else:
    missing_data = pd.DataFrame([
        {
            "column": c.name,
            "pct": c.pct_missing,
            "count": c.n_missing,
            "label": f"{c.n_missing:,} ({c.pct_missing}%)",
        }
        for c in sorted(cols_with_missing, key=lambda x: x.pct_missing, reverse=True)
    ])
    fig = px.bar(
        missing_data,
        x="pct",
        y="column",
        orientation="h",
        text="label",
        color="pct",
        color_continuous_scale="Reds",
        labels={"pct": "% " + t("quality.col.missing"), "column": t("quality.col.name")},
    )
    fig.update_layout(
        height=max(220, len(cols_with_missing) * 40),
        margin=dict(l=10, r=20, t=10, b=10),
        coloraxis_showscale=False,
        yaxis=dict(autorange="reversed"),
    )
    st.plotly_chart(fig, use_container_width=True)

st.divider()

# --------------------------------------------------------------------------- #
# 3. Actionable Suggestions (1-Click Recipe Integration)
# --------------------------------------------------------------------------- #
st.subheader(f"💡 {t('quality.suggestions.title')}")

if not report.suggestions:
    st.success(t("quality.suggestions.clean"))
else:
    for sug in report.suggestions:
        with st.container(border=True):
            col_icon, col_desc, col_btn = st.columns([0.08, 0.67, 0.25])
            with col_icon:
                st.markdown(f"### {SEVERITY_ICONS.get(sug.severity, '⚪')}")
            with col_desc:
                title_text = t(sug.title_key, **sug.message_kwargs)
                desc_text = t(sug.message_key, **sug.message_kwargs)
                st.markdown(f"**{title_text}**")
                st.caption(desc_text)
            with col_btn:
                if st.button(f"⚡ {t('quality.suggestions.apply')}", key=f"sug_btn_{sug.id}", use_container_width=True):
                    recipe = st.session_state.get("recipe", [])
                    recipe.append(sug.action_params)
                    st.session_state["recipe"] = recipe
                    flash(t("quality.suggestions.applied"), "success")
                    st.rerun()

st.divider()

# --------------------------------------------------------------------------- #
# 4. Column Health Detail Table
# --------------------------------------------------------------------------- #
st.subheader(f"📋 {t('quality.table.title')}")

table_rows = []
for col_name, cq in report.columns.items():
    type_name = cq.sem_type.value if hasattr(cq.sem_type, "value") else str(cq.sem_type)
    type_str = f"{TYPE_ICONS.get(type_name, '')} {t(f'type.{type_name}')}"

    # Summary stats formatting
    if cq.sem_type == SemType.NUMERIC:
        min_v = cq.stats.get("min", "—")
        max_v = cq.stats.get("max", "—")
        med_v = cq.stats.get("median", "—")
        summary_str = f"min: {min_v} | med: {med_v} | max: {max_v}"
        outlier_str = f"{cq.n_outliers:,} ({cq.pct_outliers}%)"
    elif cq.sem_type in (SemType.CATEGORICAL, SemType.BOOLEAN, SemType.TEXT):
        top_items = cq.stats.get("top_values", {})
        if top_items:
            summary_str = ", ".join(f"{k} ({v})" for k, v in list(top_items.items())[:3])
        else:
            summary_str = "—"
        outlier_str = "—"
    elif cq.sem_type == SemType.DATETIME:
        min_d = cq.stats.get("min_date", "—")
        max_d = cq.stats.get("max_date", "—")
        summary_str = f"{min_d} → {max_d}"
        outlier_str = "—"
    else:
        summary_str = "—"
        outlier_str = "—"

    table_rows.append({
        t("quality.col.name"): cq.name,
        t("quality.col.sem_type"): type_str,
        t("quality.col.missing"): f"{cq.n_missing:,} ({cq.pct_missing}%)",
        t("quality.col.unique"): f"{cq.n_unique:,} ({cq.pct_unique}%)",
        t("quality.col.outliers"): outlier_str,
        t("quality.col.stats"): summary_str,
    })

details_df = pd.DataFrame(table_rows)
st.dataframe(details_df, use_container_width=True, hide_index=True)
