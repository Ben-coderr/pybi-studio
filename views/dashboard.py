"""Dashboard page: KPI summary cards, interactive global filters, chart grid, and HTML/JSON export."""
from __future__ import annotations

import json
from typing import Any

import pandas as pd
import streamlit as st

from core.charts import ChartSpec, build_chart
from core.dashboard import DashboardSpec
from core.filters import FilterSpec, apply_filters
from core.kpis import KPISpec, compute_kpi
from core.recipe import Recipe
from core.report import generate_html_report
from i18n import t
from ui.state import flash, get_recipe, get_working_df, has_data, set_recipe, show_flash

st.title(f"🧭 {t('dashboard.title')}")
st.caption(t("dashboard.subtitle"))
show_flash()

if not has_data():
    st.info(t("common.need_data"))
    st.stop()

df, _ = get_working_df()
if df is None or df.empty:
    st.info(t("common.need_data"))
    st.stop()

dataset_name = st.session_state.get("dataset_name", "Dataset")
all_cols = list(df.columns)
num_cols = [c for c in all_cols if pd.api.types.is_numeric_dtype(df[c])]

# Retrieve or initialize KPIs and Charts from session state
raw_kpis = st.session_state.get("kpis", [])
kpi_specs: list[KPISpec] = [
    k if isinstance(k, KPISpec) else KPISpec.from_dict(k) for k in raw_kpis
]

raw_charts = st.session_state.get("charts", [])
chart_specs: list[ChartSpec] = [
    c if isinstance(c, ChartSpec) else ChartSpec.from_dict(c) for c in raw_charts
]

# --------------------------------------------------------------------------- #
# 1. Global Filters Bar
# --------------------------------------------------------------------------- #
with st.expander(f"🔍 {t('dashboard.filter.title')}", expanded=True):
    filter_cols = [c for c in all_cols if 2 <= df[c].nunique(dropna=True) <= 30]
    active_filters: list[FilterSpec] = []

    if not filter_cols and not num_cols:
        st.caption("No suitable filter columns detected.")
    else:
        # Pick up to 3 filter controls
        f_cols_render = st.columns(min(3, max(1, len(filter_cols) + (1 if num_cols else 0))))
        f_idx = 0

        # Categorical multiselect filters
        for col_name in filter_cols[:2]:
            unique_vals = sorted([str(x) for x in df[col_name].dropna().unique()])
            with f_cols_render[f_idx % len(f_cols_render)]:
                selected = st.multiselect(
                    f"Filter: {col_name}",
                    options=unique_vals,
                    key=f"dash_filt_{col_name}",
                )
                if selected:
                    active_filters.append(
                        FilterSpec(column=col_name, filter_type="categorical_multiselect", value=selected)
                    )
            f_idx += 1

        # Numeric range filter
        if num_cols and f_idx < len(f_cols_render):
            target_num = num_cols[0]
            min_val = float(df[target_num].min())
            max_val = float(df[target_num].max())
            if min_val < max_val:
                with f_cols_render[f_idx % len(f_cols_render)]:
                    rng = st.slider(
                        f"Range: {target_num}",
                        min_value=min_val,
                        max_value=max_val,
                        value=(min_val, max_val),
                        key=f"dash_filt_num_{target_num}",
                    )
                    if rng != (min_val, max_val):
                        active_filters.append(
                            FilterSpec(column=target_num, filter_type="numeric_range", value=rng)
                        )

    filtered_df = apply_filters(df, active_filters)
    pct_kept = round((len(filtered_df) / len(df)) * 100, 1) if len(df) > 0 else 100.0
    st.caption(t("dashboard.filter.active", filtered=len(filtered_df), total=len(df), pct=pct_kept))

st.divider()

# --------------------------------------------------------------------------- #
# 2. Key Performance Indicators (KPIs)
# --------------------------------------------------------------------------- #
st.subheader(f"📌 {t('dashboard.kpi.title')}")

if kpi_specs:
    kpi_cols = st.columns(min(4, len(kpi_specs)))
    for idx, kpi in enumerate(kpi_specs):
        with kpi_cols[idx % len(kpi_cols)]:
            with st.container(border=True):
                res = compute_kpi(kpi, filtered_df)
                st.caption(res.title)
                st.markdown(f"### {res.formatted_value}")
                st.caption(f"{res.agg.upper()} • {kpi.column}")
                if st.button("✕", key=f"del_kpi_{idx}", help="Remove KPI"):
                    kpi_specs.pop(idx)
                    st.session_state["kpis"] = [k.to_dict() for k in kpi_specs]
                    st.rerun()

# Add KPI expander form
with st.expander(f"➕ {t('dashboard.kpi.add')}"):
    k_col1, k_col2, k_col3 = st.columns(3)
    with k_col1:
        new_kpi_col = st.selectbox(t("dashboard.kpi.col"), all_cols, key="new_kpi_col")
        new_kpi_title = st.text_input(t("dashboard.kpi.name"), value=f"Total {new_kpi_col}", key="new_kpi_title")
    with k_col2:
        new_kpi_agg = st.selectbox(t("dashboard.kpi.agg"), ["sum", "mean", "median", "min", "max", "count", "distinct"], key="new_kpi_agg")
        new_kpi_fmt = st.selectbox(t("dashboard.kpi.format"), ["number", "currency", "percent", "integer"], key="new_kpi_fmt")
    with k_col3:
        new_kpi_pref = st.text_input(t("dashboard.kpi.prefix"), value="", key="new_kpi_pref")
        new_kpi_suff = st.text_input(t("dashboard.kpi.suffix"), value="", key="new_kpi_suff")
        if st.button(t("dashboard.kpi.add"), key="btn_add_kpi", use_container_width=True):
            new_spec = KPISpec(
                title=new_kpi_title,
                column=new_kpi_col,
                agg=new_kpi_agg,
                format_str=new_kpi_fmt,
                prefix=new_kpi_pref,
                suffix=new_kpi_suff,
            )
            kpi_specs.append(new_spec)
            st.session_state["kpis"] = [k.to_dict() for k in kpi_specs]
            flash("KPI added to dashboard!", "success")
            st.rerun()

st.divider()

# --------------------------------------------------------------------------- #
# 3. Visualizations Grid (2 Columns)
# --------------------------------------------------------------------------- #
st.subheader(f"🖼️ {t('dashboard.charts.title')}")

if not chart_specs:
    st.info(t("dashboard.charts.empty"))
else:
    grid_cols = st.columns(2)
    for idx, c_spec in enumerate(chart_specs):
        with grid_cols[idx % 2]:
            with st.container(border=True):
                head_c, del_c = st.columns([0.85, 0.15])
                with head_c:
                    st.markdown(f"**{c_spec.title or c_spec.chart_type.title()}**")
                with del_c:
                    if st.button("🗑️", key=f"del_chart_{idx}", help=t("dashboard.charts.remove")):
                        chart_specs.pop(idx)
                        st.session_state["charts"] = [c.to_dict() for c in chart_specs]
                        st.rerun()

                fig = build_chart(c_spec, filtered_df)
                st.plotly_chart(fig, use_container_width=True, key=f"dash_chart_{idx}")

st.divider()

# --------------------------------------------------------------------------- #
# 4. Persistence & Export Toolbar
# --------------------------------------------------------------------------- #
dash_spec = DashboardSpec(
    name=f"{dataset_name} Dashboard",
    kpis=kpi_specs,
    charts=chart_specs,
    filters=active_filters,
    recipe=get_recipe(),
)

st.markdown(f"**💾 {t('dashboard.toolbar.save')} & Export**")
tb_col1, tb_col2, tb_col3, tb_col4 = st.columns(4)

with tb_col1:
    st.download_button(
        label=f"💾 {t('dashboard.toolbar.save')}",
        data=dash_spec.to_json(),
        file_name=f"{dataset_name.split('.')[0]}_dashboard.pybi.json",
        mime="application/json",
        use_container_width=True,
    )

with tb_col2:
    html_report = generate_html_report(dash_spec, filtered_df, dataset_name)
    st.download_button(
        label=f"🌐 {t('dashboard.toolbar.export_html')}",
        data=html_report.encode("utf-8"),
        file_name=f"{dataset_name.split('.')[0]}_report.html",
        mime="text/html",
        use_container_width=True,
    )

with tb_col3:
    csv_bytes = filtered_df.to_csv(index=False).encode("utf-8")
    st.download_button(
        label=f"📄 {t('dashboard.toolbar.export_csv')}",
        data=csv_bytes,
        file_name=f"{dataset_name.split('.')[0]}_filtered.csv",
        mime="text/csv",
        use_container_width=True,
    )

with tb_col4:
    uploaded_dash = st.file_uploader(t("dashboard.toolbar.load"), type=["json"], key="up_dash", label_visibility="collapsed")
    if uploaded_dash is not None:
        try:
            content = uploaded_dash.read().decode("utf-8")
            loaded = DashboardSpec.from_json(content)
            st.session_state["kpis"] = [k.to_dict() for k in loaded.kpis]
            st.session_state["charts"] = [c.to_dict() for c in loaded.charts]
            if loaded.recipe and loaded.recipe.steps:
                set_recipe(loaded.recipe)
            flash(t("dashboard.load.success", name=loaded.name), "success")
            st.rerun()
        except Exception as exc:
            st.error(t("dashboard.load.error", error=str(exc)))
