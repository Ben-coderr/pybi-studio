"""Prepare page: visual cleaning recipe timeline, transform builder, undo, JSON replay."""
from __future__ import annotations

import json
from typing import Any

import pandas as pd
import streamlit as st

from core.profiler import SemType
from core.recipe import Recipe, Step
from i18n import t
from ui.state import flash, get_profiles, get_recipe, get_typed_df, get_working_df, has_data, set_recipe, show_flash

OP_ICONS = {
    "drop_na": "🧹",
    "fill_na": "🩹",
    "drop_duplicates": "🔁",
    "rename_column": "✏️",
    "drop_columns": "🗑️",
    "cast_type": "🏷️",
    "filter_rows": "🔍",
    "cap_outliers": "✂️",
    "derive_column": "🧮",
    "bin_column": "📦",
    "extract_date_parts": "📅",
}


def format_step_desc(step: Step) -> str:
    """Format step parameters into a human-readable sentence."""
    op = step.op
    p = step.params
    if op == "drop_duplicates":
        cols = p.get("subset")
        return f"Remove duplicate rows across {cols if cols else 'all columns'}"
    if op == "fill_na":
        return f"Fill missing in '{p.get('column')}' using {p.get('strategy')} ({p.get('value', '')})"
    if op == "drop_na":
        return f"Drop rows where {p.get('columns') or 'any column'} is missing"
    if op == "rename_column":
        return f"Rename '{p.get('old_name')}' to '{p.get('new_name')}'"
    if op == "drop_columns":
        return f"Drop columns: {p.get('columns')}"
    if op == "cast_type":
        return f"Cast '{p.get('column')}' to {p.get('target_type')}"
    if op == "filter_rows":
        return f"Filter '{p.get('column')}' {p.get('operator')} {p.get('value')}"
    if op == "cap_outliers":
        return f"Cap '{p.get('column')}' outliers to [{p.get('lower')}, {p.get('upper')}]"
    if op == "derive_column":
        return f"New column '{p.get('new_column')}' = {p.get('formula')}"
    if op == "bin_column":
        return f"Bin '{p.get('column')}' into '{p.get('new_column')}' ({p.get('n_bins')} {p.get('strategy')} bins)"
    if op == "extract_date_parts":
        return f"Extract {p.get('parts')} from date column '{p.get('column')}'"
    return f"{op}: {p}"


st.title(f"🧹 {t('prepare.title')}")
st.caption(t("prepare.subtitle"))
show_flash()

if not has_data():
    st.info(t("common.need_data"))
    st.stop()

typed_df, _ = get_typed_df()
if typed_df is None:
    st.info(t("common.need_data"))
    st.stop()

profiles = get_profiles()
recipe = get_recipe()
working_df, results = get_working_df()
result_map = {r.step_id: r for r in results}

# --------------------------------------------------------------------------- #
# 1. Overview Metrics Row
# --------------------------------------------------------------------------- #
col_orig, col_prep, col_steps = st.columns(3)
with col_orig:
    with st.container(border=True):
        st.metric(
            t("prepare.stats.original"),
            f"{len(typed_df):,} rows × {typed_df.shape[1]} cols",
        )
with col_prep:
    with st.container(border=True):
        row_diff = len(working_df) - len(typed_df)
        col_diff = working_df.shape[1] - typed_df.shape[1]
        delta_str = f"{row_diff:+,} rows, {col_diff:+,} cols"
        st.metric(
            t("prepare.stats.prepared"),
            f"{len(working_df):,} rows × {working_df.shape[1]} cols",
            delta=delta_str if (row_diff != 0 or col_diff != 0) else None,
        )
with col_steps:
    with st.container(border=True):
        active_count = sum(1 for s in recipe.steps if s.enabled)
        st.metric(t("prepare.stats.steps"), f"{active_count} / {len(recipe.steps)}")

st.divider()

# --------------------------------------------------------------------------- #
# 2. Main Layout: Timeline (Left) & Transform Builder (Right)
# --------------------------------------------------------------------------- #
col_timeline, col_builder = st.columns([0.55, 0.45], gap="large")

# --- LEFT: RECIPE TIMELINE ---
with col_timeline:
    st.subheader(f"📜 {t('prepare.timeline.title')}")

    if not recipe.steps:
        st.info(t("prepare.timeline.empty"))
    else:
        for idx, step in enumerate(recipe.steps):
            res = result_map.get(step.id)
            with st.container(border=True):
                c_icon, c_content, c_actions = st.columns([0.1, 0.65, 0.25])
                with c_icon:
                    st.markdown(f"### {OP_ICONS.get(step.op, '⚙️')}")
                with c_content:
                    op_title = t(f"prepare.op.{step.op}") if f"prepare.op.{step.op}" in t("prepare.op.drop_na") else step.op
                    st.markdown(f"**{idx + 1}. {op_title}**")
                    st.caption(format_step_desc(step))
                    if res:
                        if res.success:
                            st.caption(f"Rows: {res.rows_before:,} → {res.rows_after:,} ({res.rows_after - res.rows_before:+,})")
                        else:
                            st.error(f"Error: {res.error}")
                with c_actions:
                    # Enable/disable toggle
                    chk = st.checkbox("Active", value=step.enabled, key=f"chk_step_{step.id}")
                    if chk != step.enabled:
                        recipe.toggle_step(step.id, chk)
                        set_recipe(recipe)
                        st.rerun()

                    # Move up / down / delete buttons
                    b_up, b_down, b_del = st.columns(3)
                    with b_up:
                        if st.button("⬆️", key=f"up_{step.id}", disabled=(idx == 0)):
                            recipe.move_step(step.id, -1)
                            set_recipe(recipe)
                            st.rerun()
                    with b_down:
                        if st.button("⬇️", key=f"down_{step.id}", disabled=(idx == len(recipe.steps) - 1)):
                            recipe.move_step(step.id, 1)
                            set_recipe(recipe)
                            st.rerun()
                    with b_del:
                        if st.button("🗑️", key=f"del_{step.id}"):
                            recipe.remove_step(step.id)
                            set_recipe(recipe)
                            st.rerun()

        # Recipe action bar
        bar_col1, bar_col2 = st.columns(2)
        with bar_col1:
            if st.button(f"↩️ {t('prepare.timeline.undo')}", use_container_width=True):
                recipe.undo()
                set_recipe(recipe)
                st.rerun()
        with bar_col2:
            if st.button(f"🗑️ {t('prepare.timeline.clear')}", use_container_width=True):
                recipe.steps.clear()
                set_recipe(recipe)
                st.rerun()

    # Export & Import Recipe JSON
    st.markdown("---")
    st.markdown(f"**💾 {t('prepare.timeline.export')} / {t('prepare.timeline.import')}**")
    exp_col, imp_col = st.columns(2)
    with exp_col:
        st.download_button(
            label=f"📥 {t('prepare.timeline.export')}",
            data=recipe.to_json(),
            file_name="cleaning_recipe.pybi.json",
            mime="application/json",
            use_container_width=True,
        )
    with imp_col:
        uploaded_recipe = st.file_uploader(t("prepare.timeline.import"), type=["json"], label_visibility="collapsed")
        if uploaded_recipe is not None:
            try:
                content = uploaded_recipe.read().decode("utf-8")
                imported = Recipe.from_json(content)
                valid, issues = imported.validate(typed_df)
                if not valid:
                    st.error(t("prepare.timeline.import_error", error=", ".join(issues)))
                else:
                    if st.button(f"▶️ {t('prepare.timeline.import_btn')}", use_container_width=True):
                        set_recipe(imported)
                        flash(t("prepare.timeline.import_success"), "success")
                        st.rerun()
            except Exception as exc:
                st.error(t("prepare.timeline.import_error", error=str(exc)))


# --- RIGHT: TRANSFORM BUILDER ---
with col_builder:
    st.subheader(f"🛠️ {t('prepare.builder.title')}")

    all_cols = list(working_df.columns)
    num_cols = [c for c in all_cols if pd.api.types.is_numeric_dtype(working_df[c])]
    date_cols = [c for c in all_cols if pd.api.types.is_datetime64_any_dtype(working_df[c])]

    tab_missing, tab_filt, tab_cols, tab_outl, tab_calc = st.tabs([
        t("prepare.tab.missing_dupes"),
        t("prepare.tab.filter"),
        t("prepare.tab.columns"),
        t("prepare.tab.outliers_bins"),
        t("prepare.tab.derived_dates"),
    ])

    # TAB 1: MISSING & DUPES
    with tab_missing:
        st.markdown(f"**🩹 {t('prepare.op.fill_na')}**")
        fill_col = st.selectbox("Column to fill", all_cols, key="fill_col")
        fill_strat = st.selectbox("Strategy", ["median", "mean", "mode", "constant", "ffill", "bfill"], key="fill_strat")
        fill_val_input = ""
        if fill_strat == "constant":
            fill_val_input = st.text_input("Constant value", key="fill_const")
        if st.button(f"{t('prepare.btn.add')} (Fill)", key="btn_add_fill", use_container_width=True):
            params: dict[str, Any] = {"column": fill_col, "strategy": fill_strat}
            if fill_strat == "constant":
                params["value"] = fill_val_input
            recipe.add_step("fill_na", params)
            set_recipe(recipe)
            flash(t("prepare.step.success"))
            st.rerun()

        st.divider()
        st.markdown(f"**🧹 {t('prepare.op.drop_na')}**")
        drop_cols_sel = st.multiselect("Columns (leave empty for any column)", all_cols, key="drop_na_cols")
        if st.button(f"{t('prepare.btn.add')} (Drop NA)", key="btn_add_drop_na", use_container_width=True):
            recipe.add_step("drop_na", {"columns": drop_cols_sel, "how": "any"})
            set_recipe(recipe)
            flash(t("prepare.step.success"))
            st.rerun()

        st.divider()
        st.markdown(f"**🔁 {t('prepare.op.drop_duplicates')}**")
        if st.button(f"{t('prepare.btn.add')} (Deduplicate)", key="btn_add_dedupe", use_container_width=True):
            recipe.add_step("drop_duplicates", {})
            set_recipe(recipe)
            flash(t("prepare.step.success"))
            st.rerun()

    # TAB 2: FILTER ROWS
    with tab_filt:
        st.markdown(f"**🔍 {t('prepare.op.filter_rows')}**")
        f_col = st.selectbox("Column", all_cols, key="filt_col")
        f_op = st.selectbox("Operator", ["==", "!=", ">", "<", ">=", "<=", "contains", "not_contains", "in", "is_null", "not_null"], key="filt_op")
        f_val = ""
        if f_op not in ("is_null", "not_null"):
            f_val = st.text_input("Value", key="filt_val")
        if st.button(f"{t('prepare.btn.add')} (Filter)", key="btn_add_filter", use_container_width=True):
            recipe.add_step("filter_rows", {"column": f_col, "operator": f_op, "value": f_val})
            set_recipe(recipe)
            flash(t("prepare.step.success"))
            st.rerun()

    # TAB 3: COLUMNS & TYPES
    with tab_cols:
        st.markdown(f"**✏️ {t('prepare.op.rename_column')}**")
        r_old = st.selectbox("Column to rename", all_cols, key="ren_old")
        r_new = st.text_input("New name", key="ren_new")
        if st.button(f"{t('prepare.btn.add')} (Rename)", key="btn_add_ren", use_container_width=True):
            if r_new and r_new != r_old:
                recipe.add_step("rename_column", {"old_name": r_old, "new_name": r_new})
                set_recipe(recipe)
                flash(t("prepare.step.success"))
                st.rerun()

        st.divider()
        st.markdown(f"**🗑️ {t('prepare.op.drop_columns')}**")
        cols_to_drop = st.multiselect("Columns to remove", all_cols, key="drop_cols_sel")
        if st.button(f"{t('prepare.btn.add')} (Drop Columns)", key="btn_add_drop_cols", use_container_width=True):
            if cols_to_drop:
                recipe.add_step("drop_columns", {"columns": cols_to_drop})
                set_recipe(recipe)
                flash(t("prepare.step.success"))
                st.rerun()

        st.divider()
        st.markdown(f"**🏷️ {t('prepare.op.cast_type')}**")
        c_col = st.selectbox("Column to cast", all_cols, key="cast_col")
        c_type = st.selectbox("Target type", ["numeric", "categorical", "datetime", "boolean", "text"], key="cast_type")
        if st.button(f"{t('prepare.btn.add')} (Cast)", key="btn_add_cast", use_container_width=True):
            recipe.add_step("cast_type", {"column": c_col, "target_type": c_type})
            set_recipe(recipe)
            flash(t("prepare.step.success"))
            st.rerun()

    # TAB 4: OUTLIERS & BINS
    with tab_outl:
        st.markdown(f"**✂️ {t('prepare.op.cap_outliers')}**")
        if not num_cols:
            st.caption("No numeric columns available.")
        else:
            o_col = st.selectbox("Numeric column", num_cols, key="outl_col")
            o_lower = st.number_input("Lower cap (optional)", value=0.0, key="outl_low")
            o_upper = st.number_input("Upper cap (optional)", value=1000.0, key="outl_up")
            if st.button(f"{t('prepare.btn.add')} (Cap Outliers)", key="btn_add_outl", use_container_width=True):
                recipe.add_step("cap_outliers", {"column": o_col, "method": "custom", "lower": o_lower, "upper": o_upper})
                set_recipe(recipe)
                flash(t("prepare.step.success"))
                st.rerun()

        st.divider()
        st.markdown(f"**📦 {t('prepare.op.bin_column')}**")
        if num_cols:
            b_col = st.selectbox("Column to bin", num_cols, key="bin_col")
            b_new = st.text_input("New binned column name", value=f"{b_col}_bin", key="bin_new")
            b_n = st.slider("Number of bins", min_value=2, max_value=10, value=4, key="bin_n")
            b_strat = st.selectbox("Binning method", ["equal_width", "quantile"], key="bin_strat")
            if st.button(f"{t('prepare.btn.add')} (Bin)", key="btn_add_bin", use_container_width=True):
                recipe.add_step("bin_column", {"column": b_col, "new_column": b_new, "n_bins": b_n, "strategy": b_strat})
                set_recipe(recipe)
                flash(t("prepare.step.success"))
                st.rerun()

    # TAB 5: FORMULAS & DATES
    with tab_calc:
        st.markdown(f"**🧮 {t('prepare.op.derive_column')}**")
        d_new = st.text_input("New column name", key="der_new")
        d_form = st.text_input("Formula (e.g. price * quantity)", key="der_form")
        st.caption("Allowed operators: + - * / % **")
        if st.button(f"{t('prepare.btn.add')} (Formula)", key="btn_add_formula", use_container_width=True):
            if d_new and d_form:
                recipe.add_step("derive_column", {"new_column": d_new, "formula": d_form})
                set_recipe(recipe)
                flash(t("prepare.step.success"))
                st.rerun()

        st.divider()
        st.markdown(f"**📅 {t('prepare.op.extract_date_parts')}**")
        if not date_cols:
            st.caption("No datetime columns detected. Cast a date column in 'Columns & Types' first.")
        else:
            dt_col = st.selectbox("Date column", date_cols, key="dt_col")
            parts_sel = st.multiselect("Features to extract", ["year", "month", "day", "dayofweek", "hour", "quarter"], default=["year", "month"], key="dt_parts")
            if st.button(f"{t('prepare.btn.add')} (Extract Dates)", key="btn_add_dt", use_container_width=True):
                recipe.add_step("extract_date_parts", {"column": dt_col, "parts": parts_sel})
                set_recipe(recipe)
                flash(t("prepare.step.success"))
                st.rerun()

# --------------------------------------------------------------------------- #
# 3. Prepared Data Preview
# --------------------------------------------------------------------------- #
st.divider()
st.subheader(f"👁️ {t('prepare.preview.title')}")
st.caption(t("prepare.preview.showing", n=min(15, len(working_df)), total=len(working_df)))
st.dataframe(working_df.head(15), use_container_width=True)
