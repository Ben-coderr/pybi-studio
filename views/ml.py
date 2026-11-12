"""Machine Learning page: explainable predictive modeling for non-programmers."""
from __future__ import annotations

import io
from typing import Any

import numpy as np
import pandas as pd
import plotly.express as px
import streamlit as st

from core.ml import (
    MLResult,
    TaskType,
    detect_task,
    predict_batch,
    predict_single,
    recommend_features,
    train_model,
)
from i18n import t
from ui.state import flash, get_profiles, get_working_df, has_data, show_flash

st.title(f"🤖 {t('ml.title')}")
st.caption(t("ml.subtitle"))
show_flash()

if not has_data():
    st.info(t("common.need_data"))
    st.stop()

df, _ = get_working_df()
if df is None or len(df) < 10:
    st.warning("At least 10 rows of data are required to train a machine learning model.")
    st.stop()

profiles = get_profiles()
prof_map = {p.name: p for p in profiles}
all_cols = list(df.columns)

# --------------------------------------------------------------------------- #
# Step 1: Target Selection & Task Auto-Detection
# --------------------------------------------------------------------------- #
st.subheader(f"🎯 {t('ml.step1.title')}")
c_target, c_task_info = st.columns([0.45, 0.55])

with c_target:
    target_col = st.selectbox(
        t("ml.step1.target"),
        options=all_cols,
        index=len(all_cols) - 1,
        key="ml_target_select",
    )

prof = prof_map.get(target_col)
sem = prof.sem_type if prof else None
task_type = detect_task(target_col, df, sem)

with c_task_info:
    with st.container(border=True):
        task_label = t("ml.task.regression") if task_type == TaskType.REGRESSION else t("ml.task.classification")
        n_unique = df[target_col].nunique(dropna=True)
        reason = f"{n_unique} unique values, {df[target_col].dtype} storage"
        st.markdown(t("ml.step1.detected", task=task_label, reason=reason))

st.divider()

# --------------------------------------------------------------------------- #
# Step 2: Feature Selection & Algorithm
# --------------------------------------------------------------------------- #
st.subheader(f"⚙️ {t('ml.step2.title')}")
col_feat, col_algo = st.columns([0.65, 0.35])

recommended = recommend_features(target_col, df, profiles)

with col_feat:
    selected_features = st.multiselect(
        t("ml.step2.features"),
        options=[c for c in all_cols if c != target_col],
        default=[c for c in recommended if c in all_cols and c != target_col],
        key="ml_features_select",
    )

with col_algo:
    if task_type == TaskType.REGRESSION:
        model_options = {
            "random_forest": "Random Forest Regressor (Recommended)",
            "linear_regression": "Linear Regression (Simple, linear)",
            "decision_tree": "Decision Tree Regressor (Rule-based)",
        }
    else:
        model_options = {
            "random_forest": "Random Forest Classifier (Recommended)",
            "logistic_regression": "Logistic Regression (Linear probabilities)",
            "decision_tree": "Decision Tree Classifier (Rule-based)",
        }

    chosen_model = st.selectbox(
        t("ml.step2.model"),
        options=list(model_options.keys()),
        format_func=lambda k: model_options[k],
        key="ml_model_select",
    )

btn_train = st.button(f"🚀 {t('ml.btn.train')}", use_container_width=True, type="primary")

if btn_train:
    feats_to_use = selected_features or [c for c in recommended if c in all_cols and c != target_col]
    if not feats_to_use:
        st.error("Please select at least one feature column.")
    else:
        with st.spinner("Training model and evaluating feature importance..."):
            try:
                res = train_model(
                    df=df,
                    target_col=target_col,
                    feature_cols=feats_to_use,
                    task_type=task_type,
                    model_name=chosen_model,
                )
                st.session_state["ml_result"] = res
                flash("Model trained and evaluated successfully!", "success")
                st.rerun()
            except Exception as exc:
                st.error(f"Training failed: {exc}")

# --------------------------------------------------------------------------- #
# Step 3: Evaluation, Takeaways & Feature Importance
# --------------------------------------------------------------------------- #
ml_result: MLResult | None = st.session_state.get("ml_result")

if ml_result and ml_result.target_col == target_col:
    st.divider()
    st.subheader(f"📈 {t('ml.step3.title')}")

    # Metrics Row
    if ml_result.task_type == TaskType.REGRESSION:
        m_col1, m_col2, m_col3 = st.columns(3)
        r2_val = ml_result.metrics.get("r2", 0.0)
        mae_val = ml_result.metrics.get("mae", 0.0)
        base_mae = ml_result.baseline_metrics.get("mae", 0.0)
        with m_col1:
            with st.container(border=True):
                st.metric("R² Score (Variance Explained)", f"{r2_val * 100:.1f}%")
        with m_col2:
            with st.container(border=True):
                delta_mae = round(mae_val - base_mae, 2)
                st.metric("MAE (Mean Absolute Error)", f"±{mae_val:g}", delta=f"{delta_mae:g} vs baseline", delta_color="inverse")
        with m_col3:
            with st.container(border=True):
                st.metric("Baseline Naive Error", f"±{base_mae:g}", help="Error if always predicting dataset mean")
    else:
        m_col1, m_col2, m_col3 = st.columns(3)
        acc_val = ml_result.metrics.get("accuracy", 0.0)
        f1_val = ml_result.metrics.get("f1_macro", 0.0)
        base_acc = ml_result.baseline_metrics.get("accuracy", 0.0)
        with m_col1:
            with st.container(border=True):
                delta_acc = round((acc_val - base_acc) * 100, 1)
                st.metric("Accuracy", f"{acc_val * 100:.1f}%", delta=f"{delta_acc:+g}% vs baseline")
        with m_col2:
            with st.container(border=True):
                st.metric("F1 Score (Macro)", f"{f1_val:.3f}")
        with m_col3:
            with st.container(border=True):
                st.metric("Baseline Majority Accuracy", f"{base_acc * 100:.1f}%", help="Accuracy if always guessing majority class")

    # Plain language explanation banner
    st.info(f"💡 **Takeaway:** {ml_result.plain_language_takeaway}")

    # Charts: Feature Importance + Evaluation Graph
    g_col1, g_col2 = st.columns(2)
    with g_col1:
        st.markdown(f"**{t('ml.step3.importances')}**")
        st.caption(ml_result.importance_summary)
        imp_df = pd.DataFrame([
            {"Feature": k, "Importance (%)": v} for k, v in ml_result.feature_importances.items()
        ]).sort_values("Importance (%)", ascending=True)
        fig_imp = px.bar(imp_df, x="Importance (%)", y="Feature", orientation="h", text="Importance (%)")
        fig_imp.update_layout(template="plotly_white", margin=dict(l=20, r=20, t=20, b=20), height=300)
        st.plotly_chart(fig_imp, use_container_width=True)

    with g_col2:
        if ml_result.task_type == TaskType.REGRESSION and ml_result.actual_vs_predicted:
            st.markdown("**Actual vs. Predicted Values**")
            st.caption("Points closer to the diagonal line represent accurate predictions.")
            avp_df = pd.DataFrame(ml_result.actual_vs_predicted)
            fig_avp = px.scatter(avp_df, x="actual", y="predicted", labels={"actual": "Actual", "predicted": "Predicted"})
            # Diagonal reference line
            min_v = min(avp_df["actual"].min(), avp_df["predicted"].min())
            max_v = max(avp_df["actual"].max(), avp_df["predicted"].max())
            fig_avp.add_shape(type="line", x0=min_v, y0=min_v, x1=max_v, y1=max_v, line=dict(color="gray", dash="dash"))
            fig_avp.update_layout(template="plotly_white", margin=dict(l=20, r=20, t=20, b=20), height=300)
            st.plotly_chart(fig_avp, use_container_width=True)
        elif ml_result.confusion_matrix and ml_result.classes:
            st.markdown("**Confusion Matrix Heatmap**")
            st.caption("Rows = Actual Class, Columns = Predicted Class.")
            cm_df = pd.DataFrame(ml_result.confusion_matrix, index=ml_result.classes, columns=ml_result.classes)
            fig_cm = px.imshow(cm_df, text_auto=True, color_continuous_scale="Blues", labels=dict(x="Predicted", y="Actual"))
            fig_cm.update_layout(template="plotly_white", margin=dict(l=20, r=20, t=20, b=20), height=300)
            st.plotly_chart(fig_cm, use_container_width=True)

    # ----------------------------------------------------------------------- #
    # Step 4: What-If Simulator & Batch Predictions
    # ----------------------------------------------------------------------- #
    st.divider()
    st.subheader(f"🔮 {t('ml.step4.title')}")

    sim_tab, batch_tab = st.tabs([t("ml.step4.simulate"), t("ml.step4.batch")])

    with sim_tab:
        st.markdown(f"**{t('ml.step4.simulate')}**")
        sim_inputs: dict[str, Any] = {}
        input_cols = st.columns(min(3, len(ml_result.features)))

        for i, feat in enumerate(ml_result.features):
            with input_cols[i % len(input_cols)]:
                s = df[feat]
                if pd.api.types.is_numeric_dtype(s):
                    med = float(s.median()) if not s.dropna().empty else 0.0
                    sim_inputs[feat] = st.number_input(f"{feat}", value=med, key=f"sim_{feat}")
                else:
                    opts = sorted([str(x) for x in s.dropna().unique()])
                    sim_inputs[feat] = st.selectbox(f"{feat}", opts if opts else ["Unknown"], key=f"sim_{feat}")

        if st.button(f"⚡ {t('ml.step4.btn_predict')}", key="btn_run_sim"):
            try:
                pred_val = predict_single(ml_result, sim_inputs)
                st.success(t("ml.step4.result", target=ml_result.target_col, val=pred_val))
            except Exception as exc:
                st.error(f"Prediction failed: {exc}")

    with batch_tab:
        st.markdown(f"**{t('ml.step4.batch')}**")
        uploaded_csv = st.file_uploader("Upload CSV to score", type=["csv"], key="batch_upload")
        if uploaded_csv is not None:
            try:
                new_data = pd.read_csv(uploaded_csv)
                scored_data = predict_batch(ml_result, new_data)
                st.dataframe(scored_data.head(10), use_container_width=True)
                csv_bytes = scored_data.to_csv(index=False).encode("utf-8")
                st.download_button(
                    label=f"📥 {t('ml.step4.download')}",
                    data=csv_bytes,
                    file_name=f"scored_{uploaded_csv.name}",
                    mime="text/csv",
                )
            except Exception as exc:
                st.error(f"Batch scoring error: {exc}")
