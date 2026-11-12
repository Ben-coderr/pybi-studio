"""Visualize page: interactive chart builder & smart rule-based recommender."""
from __future__ import annotations

import pandas as pd
import streamlit as st

from core.charts import AGGREGATIONS, CHART_TYPES, ChartSpec, build_chart
from core.recommender import recommend_charts
from i18n import t
from ui.state import flash, get_profiles, get_working_df, has_data, show_flash

CHART_ICONS = {
    "bar": "📊",
    "line": "📈",
    "area": "📉",
    "scatter": "🫧",
    "histogram": "📶",
    "box": "📦",
    "pie": "🥧",
    "donut": "🍩",
    "heatmap": "🗺️",
    "treemap": "🧱",
}


st.title(f"📊 {t('visualize.title')}")
st.caption(t("visualize.subtitle"))
show_flash()

if not has_data():
    st.info(t("common.need_data"))
    st.stop()

df, _ = get_working_df()
if df is None or df.empty:
    st.info(t("common.need_data"))
    st.stop()

profiles = get_profiles()
all_cols = list(df.columns)
num_cols = [c for c in all_cols if pd.api.types.is_numeric_dtype(df[c])]

tab_rec, tab_build, tab_nlq = st.tabs([
    t("visualize.tab.recommender"),
    t("visualize.tab.builder"),
    t("visualize.tab.nlq"),
])

# --------------------------------------------------------------------------- #
# TAB 1: SMART RECOMMENDER
# --------------------------------------------------------------------------- #
with tab_rec:
    st.markdown(f"**🎯 {t('visualize.recommender.pick')}**")
    selected_cols = st.multiselect(
        "Columns",
        options=all_cols,
        max_selections=3,
        key="rec_cols",
        label_visibility="collapsed",
    )

    recs = recommend_charts(selected_cols, df, profiles)

    if not recs:
        st.info(t("visualize.recommender.empty"))
    else:
        for idx, rec in enumerate(recs):
            with st.container(border=True):
                head_col, score_col = st.columns([0.8, 0.2])
                with head_col:
                    icon = CHART_ICONS.get(rec.chart_type, "📊")
                    st.markdown(f"#### {icon} {rec.title}")
                    st.caption(rec.reason_text)
                with score_col:
                    st.markdown(f"**⭐ {rec.score}/100**")

                # Render thumbnail chart
                fig = build_chart(rec.spec, df)
                st.plotly_chart(fig, use_container_width=True, key=f"rec_fig_{idx}")

                # Actions
                btn_load, btn_pin = st.columns([0.5, 0.5])
                with btn_load:
                    if st.button(f"✏️ {t('visualize.recommender.load')}", key=f"load_rec_{idx}", use_container_width=True):
                        st.session_state["builder_chart_type"] = rec.spec.chart_type
                        st.session_state["builder_x"] = rec.spec.x
                        st.session_state["builder_y"] = rec.spec.y
                        st.session_state["builder_color"] = rec.spec.color
                        st.session_state["builder_agg"] = rec.spec.aggregation
                        st.session_state["builder_title"] = rec.spec.title
                        flash(f"Loaded '{rec.title}' into Builder tab!", "info")
                        st.rerun()
                with btn_pin:
                    if st.button(f"📌 {t('visualize.builder.pin')}", key=f"pin_rec_{idx}", use_container_width=True):
                        charts = st.session_state.get("charts", [])
                        charts.append(rec.spec.to_dict())
                        st.session_state["charts"] = charts
                        flash(t("visualize.builder.pinned"), "success")
                        st.rerun()


# --------------------------------------------------------------------------- #
# TAB 2: MANUAL CHART BUILDER
# --------------------------------------------------------------------------- #
with tab_build:
    col_controls, col_preview = st.columns([0.35, 0.65], gap="large")

    with col_controls:
        with st.container(border=True):
            st.markdown(f"**⚙️ {t('visualize.tab.builder')}**")

            # Chart type
            default_type = st.session_state.get("builder_chart_type", "bar")
            c_type_idx = CHART_TYPES.index(default_type) if default_type in CHART_TYPES else 0
            c_type = st.selectbox(
                t("visualize.builder.chart_type"),
                CHART_TYPES,
                index=c_type_idx,
                format_func=lambda ct: f"{CHART_ICONS.get(ct, '')} {t(f'chart.{ct}')}",
                key="ctrl_type",
            )

            # X Axis
            x_default = st.session_state.get("builder_x")
            x_idx = all_cols.index(x_default) if x_default in all_cols else 0
            x_col = st.selectbox(t("visualize.builder.x"), ["(None)"] + all_cols, index=x_idx + 1 if x_default in all_cols else 0, key="ctrl_x")
            actual_x = None if x_col == "(None)" else x_col

            # Y Axis
            y_default = st.session_state.get("builder_y")
            y_idx = all_cols.index(y_default) if y_default in all_cols else 0
            y_col = st.selectbox(t("visualize.builder.y"), ["(None)"] + all_cols, index=y_idx + 1 if y_default in all_cols else 0, key="ctrl_y")
            actual_y = None if y_col == "(None)" else y_col

            # Color
            col_default = st.session_state.get("builder_color")
            color_idx = all_cols.index(col_default) if col_default in all_cols else 0
            color_col = st.selectbox(t("visualize.builder.color"), ["(None)"] + all_cols, index=color_idx + 1 if col_default in all_cols else 0, key="ctrl_color")
            actual_color = None if color_col == "(None)" else color_col

            # Aggregation (for bar, line, area, pie, donut, treemap)
            actual_agg = None
            if c_type in ("bar", "line", "area", "pie", "donut", "treemap"):
                agg_default = st.session_state.get("builder_agg", "sum")
                agg_idx = AGGREGATIONS.index(agg_default) if agg_default in AGGREGATIONS else 0
                actual_agg = st.selectbox(t("visualize.builder.agg"), AGGREGATIONS, index=agg_idx, key="ctrl_agg")

            # Bubble size for scatter
            actual_size = None
            if c_type == "scatter" and num_cols:
                size_col = st.selectbox(t("visualize.builder.size"), ["(None)"] + num_cols, key="ctrl_size")
                actual_size = None if size_col == "(None)" else size_col

            # Top N
            top_n_val = None
            if c_type in ("bar", "pie", "donut"):
                use_top_n = st.checkbox(t("visualize.builder.top_n"), value=True, key="ctrl_use_topn")
                if use_top_n:
                    top_n_val = st.slider("N", min_value=3, max_value=50, value=10, key="ctrl_topn_val")

            # Title
            def_title = st.session_state.get("builder_title", "")
            title_text = st.text_input(t("visualize.builder.title"), value=def_title, key="ctrl_title")

    with col_preview:
        # Build spec
        spec = ChartSpec(
            chart_type=c_type,
            title=title_text or f"{c_type.title()} Chart",
            x=actual_x,
            y=actual_y,
            color=actual_color,
            size=actual_size,
            aggregation=actual_agg,
            top_n=top_n_val,
        )

        fig = build_chart(spec, df)
        st.plotly_chart(fig, use_container_width=True, key="builder_preview_fig")

        # Action buttons
        btn_c1, btn_c2 = st.columns(2)
        with btn_c1:
            if st.button(f"📌 {t('visualize.builder.pin')}", use_container_width=True, key="btn_pin_manual"):
                charts = st.session_state.get("charts", [])
                charts.append(spec.to_dict())
                st.session_state["charts"] = charts
                flash(t("visualize.builder.pinned"), "success")
                st.rerun()

        with btn_c2:
            html_bytes = fig.to_html(include_plotlyjs="cdn").encode("utf-8")
            st.download_button(
                label=f"🌐 {t('visualize.builder.export_html')}",
                data=html_bytes,
                file_name=f"{c_type}_chart.html",
                mime="text/html",
                use_container_width=True,
            )

# --------------------------------------------------------------------------- #
# TAB 3: NATURAL LANGUAGE QUERY (NLQ)
# --------------------------------------------------------------------------- #
with tab_nlq:
    from core.nlq import query_to_chart

    st.markdown(f"**💬 {t('visualize.tab.nlq')}**")
    st.caption(t("visualize.nlq.prompt"))

    nlq_input = st.text_input(
        "Query",
        placeholder="e.g. average sales by region",
        key="nlq_text_input",
        label_visibility="collapsed",
    )
    if st.button(f"🔍 {t('visualize.nlq.btn')}", key="btn_nlq_run"):
        if nlq_input:
            res = query_to_chart(nlq_input, df, profiles)
            if res.success and res.spec:
                st.session_state["nlq_spec"] = res.spec
                st.session_state["nlq_provider"] = res.provider
                flash(res.explanation, "success")
                st.rerun()
            else:
                st.error(res.error)

    if "nlq_spec" in st.session_state:
        nlq_spec = st.session_state["nlq_spec"]
        provider = st.session_state.get("nlq_provider", "engine")
        st.info(t("visualize.nlq.provider", provider=provider))

        fig_nlq = build_chart(nlq_spec, df)
        st.plotly_chart(fig_nlq, use_container_width=True, key="nlq_result_fig")

        pin_col, code_col = st.columns([0.3, 0.7])
        with pin_col:
            if st.button(f"📌 {t('visualize.builder.pin')}", key="btn_pin_nlq", use_container_width=True):
                charts = st.session_state.get("charts", [])
                charts.append(nlq_spec.to_dict())
                st.session_state["charts"] = charts
                flash(t("visualize.builder.pinned"), "success")
                st.rerun()

        with code_col:
            with st.expander(t("visualize.nlq.edit_spec")):
                st.json(nlq_spec.to_dict())

