"""Data page: load a file or a sample, then inspect it and confirm column types."""
from __future__ import annotations

from pathlib import Path

import pandas as pd
import plotly.express as px
import streamlit as st

from core.loader import DEFAULT_NA_VALUES, SUPPORTED_EXTENSIONS, LoaderError, detect_format, list_excel_sheets, load_file
from core.profiler import SemType
from i18n import t
from ui.components import translated_choice
from ui.state import get_profiles, get_typed_df, flash, has_data, set_dataset, show_flash

SAMPLE_DIR = Path(__file__).resolve().parent.parent / "sample_data"
SAMPLES = ["sales", "students", "sensors"]
SEPARATORS = {"auto": None, "comma": ",", "semicolon": ";", "tab": "\t", "pipe": "|"}
ENCODING_CHOICES = ["auto", "utf-8", "cp1252", "latin-1"]
TYPE_ICONS = {"numeric": "🔢", "categorical": "🏷️", "datetime": "📅", "boolean": "✅", "id": "🆔", "text": "📝"}


def type_label(sem: str) -> str:
    return f"{TYPE_ICONS[sem]} {t(f'type.{sem}')}"


def try_load(raw: bytes, name: str, **options) -> None:
    """Load, store in session and rerun so the sidebar refreshes. Errors are shown, not raised."""
    try:
        df, report = load_file(raw, name, **options)
    except LoaderError as exc:
        st.error(t(exc.key, **exc.params))
        return
    except Exception as exc:  # unexpected file content: show it instead of crashing
        st.error(t("load.error.generic", detail=str(exc)))
        return
    set_dataset(name, df, report)
    flash(t("data.loaded", name=name, rows=len(df), cols=df.shape[1]))
    st.rerun()


# --------------------------------------------------------------------------- #
# 1. Choose a source
# --------------------------------------------------------------------------- #
st.title(f"📥 {t('nav.data')}")
st.caption(t("data.subtitle"))
show_flash()

tab_upload, tab_sample = st.tabs([t("data.tab.upload"), t("data.tab.sample")])

with tab_upload:
    uploaded = st.file_uploader(
        t("data.upload_label"),
        type=[ext.lstrip(".") for ext in SUPPORTED_EXTENSIONS],
        help=t("data.upload_help"),
    )
    if uploaded is not None:
        raw = uploaded.getvalue()
        options: dict = {}
        try:
            file_format = detect_format(uploaded.name)
        except LoaderError as exc:
            st.error(t(exc.key, **exc.params))
            file_format = None

        if file_format == "excel":
            sheets = list_excel_sheets(raw)
            options["sheet"] = st.selectbox(t("data.sheet"), sheets) if len(sheets) > 1 else sheets[0]

        with st.expander(t("data.options")):
            if file_format == "csv":
                c1, c2 = st.columns(2)
                sep_key = translated_choice(c1.selectbox, t("data.separator"), {k: t(f"data.sep.{k}") for k in SEPARATORS})
                options["separator"] = SEPARATORS[sep_key]
                enc = translated_choice(c2.selectbox, t("data.encoding"), {e: t("data.auto") if e == "auto" else e for e in ENCODING_CHOICES})
                options["encoding"] = None if enc == "auto" else enc
            na_text = st.text_input(t("data.na_values"), ", ".join(DEFAULT_NA_VALUES), help=t("data.na_values_help"))
            options["na_values"] = [v.strip() for v in na_text.split(",") if v.strip()]

        if file_format and st.button(t("data.load"), type="primary", key="load_upload"):
            try_load(raw, uploaded.name, **options)

with tab_sample:
    sample = translated_choice(st.radio, t("data.choose_sample"), {s: f"{s}.csv — {t(f'home.sample.{s}')}" for s in SAMPLES})
    if st.button(t("data.load_sample"), type="primary", key="load_sample"):
        try_load((SAMPLE_DIR / f"{sample}.csv").read_bytes(), f"{sample}.csv")

if not has_data():
    st.info(t("data.empty_state"))
    st.stop()

# --------------------------------------------------------------------------- #
# 2. Overview of the loaded dataset
# --------------------------------------------------------------------------- #
df, conversion_failures = get_typed_df()
report = st.session_state["load_report"]

st.divider()
st.subheader(t("data.overview", name=st.session_state["dataset_name"]))

total_cells = df.size
missing_cells = int(df.isna().sum().sum())
m = st.columns(5)
m[0].metric(t("data.metric.rows"), f"{len(df):,}")
m[1].metric(t("data.metric.cols"), df.shape[1])
m[2].metric(t("data.metric.missing"), f"{100 * missing_cells / total_cells:.1f} %", help=t("data.metric.missing_help", n=missing_cells))
m[3].metric(t("data.metric.duplicates"), f"{int(df.duplicated().sum()):,}")
m[4].metric(t("data.metric.memory"), f"{df.memory_usage(deep=True).sum() / 1e6:.1f} MB")

details = [t("data.report.format", fmt=report.file_format.upper())]
if report.encoding:
    details.append(t("data.report.encoding", enc=report.encoding))
if report.separator:
    details.append(t("data.report.separator", sep=repr(report.separator)))
if report.decimal:
    details.append(t("data.report.decimal", dec=repr(report.decimal)))
if report.sheet:
    details.append(t("data.report.sheet", sheet=report.sheet))
st.caption(t("data.report.detected") + " " + " · ".join(details))
for key, params in report.warnings:
    st.warning(t(key, **params))

# --------------------------------------------------------------------------- #
# 3. Preview
# --------------------------------------------------------------------------- #
st.subheader(t("data.preview"))
c1, c2 = st.columns([1, 3])
n_rows = c1.number_input(t("data.preview_rows"), min_value=5, max_value=1000, value=20, step=5)
with c2:
    mode = translated_choice(st.radio, t("data.preview_mode"), {m: t(f"data.preview.{m}") for m in ("head", "tail", "random")}, horizontal=True)
preview = {"head": df.head, "tail": df.tail}.get(mode, lambda n: df.sample(min(n, len(df)), random_state=0))(int(n_rows))
st.dataframe(preview, width="stretch")

# --------------------------------------------------------------------------- #
# 4. Column types (editable)
# --------------------------------------------------------------------------- #
st.subheader(t("data.schema"))
st.caption(t("data.schema_help"))

profiles = get_profiles()
labels = {sem.value: type_label(sem.value) for sem in SemType}
label_to_type = {v: k for k, v in labels.items()}

# The editor shows the *current* types; when the user changes one we store it
# and rerun. The key includes the language (column headers are translated) and
# the dataset id (a new file starts with a fresh editor).
current_types = st.session_state["column_types"]
schema = pd.DataFrame(
    {
        t("data.col.column"): [p.name for p in profiles],
        t("data.col.type"): [labels[current_types[p.name]] for p in profiles],
        t("data.col.detected"): [labels[p.sem_type.value] for p in profiles],
        t("data.col.missing"): [p.pct_missing for p in profiles],
        t("data.col.unique"): [p.n_unique for p in profiles],
        t("data.col.examples"): [", ".join(p.examples) for p in profiles],
    }
)
editor_key = f"schema_editor_{st.session_state['dataset_id']}_{st.session_state['lang']}"
edited = st.data_editor(
    schema,
    key=editor_key,
    hide_index=True,
    width="stretch",
    disabled=[c for c in schema.columns if c != t("data.col.type")],
    column_config={
        t("data.col.type"): st.column_config.SelectboxColumn(options=list(labels.values()), required=True),
        t("data.col.missing"): st.column_config.ProgressColumn(format="%.1f %%", min_value=0, max_value=100),
    },
)
new_types = {col: label_to_type[label] for col, label in zip(edited[t("data.col.column")], edited[t("data.col.type")])}
if new_types != current_types:
    st.session_state["column_types"] = new_types
    st.rerun()

if st.button(t("data.reset_types")):
    st.session_state["column_types"] = {p.name: p.sem_type.value for p in profiles}
    st.session_state.pop(editor_key, None)
    st.rerun()

for col, n in conversion_failures.items():
    st.warning(t("data.conversion_failed", n=n, col=col, type=t(f"type.{st.session_state['column_types'][col]}")))

# --------------------------------------------------------------------------- #
# 5. Column explorer
# --------------------------------------------------------------------------- #
st.subheader(t("data.explorer"))
col = st.selectbox(t("data.explorer_pick"), df.columns)
series = df[col]
sem = st.session_state["column_types"][col]
left, right = st.columns([1, 2])

with left:
    st.markdown(f"**{col}** — {labels[sem]}")
    stats = {t("data.stat.count"): f"{series.notna().sum():,}", t("data.stat.missing"): f"{series.isna().sum():,}", t("data.stat.unique"): f"{series.nunique():,}"}
    if sem == "numeric":
        desc = series.describe()
        stats.update({t(f"data.stat.{k}"): f"{desc[k]:,.2f}" for k in ["mean", "std", "min", "50%", "max"]})
    elif sem == "datetime":
        stats.update({t("data.stat.min"): str(series.min()), t("data.stat.max"): str(series.max())})
    elif series.notna().any():
        top = series.value_counts().head(1)
        stats[t("data.stat.top")] = f"{top.index[0]} ({top.iloc[0]:,})"
    st.table(pd.Series(stats, name=t("data.stat.value")))

with right:
    if series.notna().sum() == 0:
        st.info(t("data.explorer_empty"))
    elif sem == "numeric":
        fig = px.histogram(series.dropna(), x=col, nbins=40, marginal="box")
    elif sem == "datetime":
        counts = series.dropna().dt.to_period("M").dt.to_timestamp().value_counts().sort_index()
        fig = px.line(x=counts.index, y=counts.values, labels={"x": col, "y": t("data.stat.count")}, markers=True)
    elif sem in ("categorical", "boolean"):
        counts = series.astype("string").fillna(t("data.missing_label")).value_counts().head(15)
        fig = px.bar(x=counts.values, y=counts.index, orientation="h", labels={"x": t("data.stat.count"), "y": col})
        fig.update_yaxes(autorange="reversed")
    else:  # id / text: distribution of text length is the only meaningful picture
        lengths = series.dropna().astype("string").str.len()
        fig = px.histogram(lengths, nbins=30, labels={"value": t("data.text_length")})
    if series.notna().sum() > 0:
        fig.update_layout(height=320, margin=dict(l=10, r=10, t=10, b=10), showlegend=False)
        st.plotly_chart(fig, width="stretch")
