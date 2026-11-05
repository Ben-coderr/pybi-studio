# PyBI Studio — Master Plan

## Context
ING4 Data Visualization open-ended project (brief: `2026-11-05 10.12.17.jpg`). Build **PyBI Studio**, a Python app inspired by Power BI, for **non-programmers**. It must:
1. Work with **any dataset** (business, education, engineering) with **no source code changes**
2. **Load** data, check **data quality**, **prepare/clean** it
3. Build **interactive charts**, **filters**, **KPIs / summary indicators**
4. Offer a **dashboard/report** that can be **saved, reused and exported**
5. Include **introductory ML** (prediction/classification) with results a user can understand

Deliverables: the working app + run instructions, a technical report (problem, design choices, architecture, functions, **evidence it works on several datasets**), an **AI-use report** (prompts, LLM, outputs, what was kept or changed, how it was checked), and a **live demo + small modification request**.
Grading focus: originality, UX usefulness, correctness and generality, **understanding of your own code**, transparent AI use. "A polished UI can't make up for code you can't explain."

**Decisions made:** Streamlit, solo, about 2–3 weeks, FR/EN toggle, all 4 standout features: chart recommender, recipe replay, auto-insights, NL queries (LLM). Since you're solo, the extras are **tiered**: the core requirements come first, and the LLM feature is last and optional.

---

## Tech stack (each choice is justified in the report)
| Concern | Choice | Why |
|---|---|---|
| UI | **Streamlit** (`st.navigation`) | Web UI in pure Python, fast to change live in the demo |
| Data | **pandas** (+ openpyxl, pyarrow) | Standard, easy to explain |
| Charts | **Plotly Express** | Interactive (hover, zoom, select), exports to HTML/PNG |
| ML | **scikit-learn** | Pipelines, simple models that are easy to explain |
| Explainability | sklearn `permutation_importance` + coefficients | No heavy SHAP dependency |
| Export | Plotly HTML + **Jinja2** HTML report; JSON for dashboards | Self-contained files you can share |
| Image export | **kaleido** | PNG charts for the report |
| NL queries | **Anthropic Python SDK** (`claude-sonnet-5-5`), optional | Turned off cleanly when no API key is set |
| Tests | **pytest** | Shows correctness and generality |

## Architecture: logic kept separate from UI (key for "explain your code")
```
pybi_studio/
├── app.py                     # Streamlit entry: page config, language toggle, session init, navigation
├── views/                     # one file per page, registered via st.navigation (translatable titles)
│   ├── home.py, data.py, quality.py, prepare.py,
│   └── visualize.py, dashboard.py, insights.py, ml.py
├── core/                      # PURE PYTHON, no streamlit imports → unit-testable
│   ├── loader.py              # read csv/xlsx/json/parquet, encoding+separator sniffing
│   ├── profiler.py            # infer semantic types (numeric/categorical/datetime/id/text/bool)
│   ├── quality.py             # missing, duplicates, outliers (IQR), constant cols, type issues → score
│   ├── recipe.py              # Step dataclass, Recipe (list of steps), apply(), to/from JSON
│   ├── transforms.py          # registry of cleaning ops (fill/drop/cast/rename/filter/derive/bin/dedupe)
│   ├── charts.py              # build_chart(spec, df) → plotly fig ; ChartSpec dataclass
│   ├── recommender.py         # rule-based: column types → ranked chart types
│   ├── filters.py             # FilterSpec → apply to df
│   ├── kpis.py                # KPI spec (agg, column, format, delta vs. period)
│   ├── insights.py            # trend, correlation, outliers, top contributors, seasonality → sentences
│   ├── ml.py                  # task detection, pipeline build, train/eval, importance, predict
│   ├── dashboard.py           # Dashboard model (tiles+filters+kpis+recipe) ↔ JSON
│   ├── report.py              # Jinja2 HTML report export
│   └── nlq.py                 # NL → ChartSpec JSON via LLM (validated against schema)
├── i18n/ en.json, fr.json, i18n.py   # t("key") helper, toggle in sidebar
├── ui/ components.py, state.py      # shared widgets, session_state helpers
├── assets/ style.css, logo
├── scripts/generate_samples.py   # reproducible synthetic datasets
├── sample_data/ sales.csv, students.csv, sensors.csv   # 3 domains from the brief
├── templates/ report.html.j2
├── tests/ test_loader.py, test_quality.py, test_recipe.py, test_recommender.py, test_ml.py, test_generality.py
├── requirements.txt, README.md
└── docs/ technical_report.md, ai_use_report.md, prompts_log.md
```
**Key design idea:** everything the user does is stored as **declarative specs** (Recipe steps, ChartSpec, FilterSpec, KPISpec) serialized to JSON. That single idea gives you:
- generality: specs refer to column names, never hard-coded columns
- reusability: a dashboard is a JSON file you can reload and **re-apply to a new file with the same schema**
- NL queries: the LLM only outputs a ChartSpec JSON, which gets validated and is never run as code (safe and explainable)
- a demo modification is easy: adding a new chart type or transform means one entry in a registry

## Feature spec by page

**1. Data:** upload CSV/Excel/JSON/Parquet, or pick one of 3 sample datasets. Auto-detect separator and encoding, show a preview, show the schema with inferred semantic types (the user can override them). Excel: choose the sheet.

**2. Quality:** per-column table (type, % missing, unique count, outliers, sample values), dataset **health score 0–100** with a breakdown, missing-values heatmap, duplicate count, warnings in plain language ("Column *age* has 12% missing values → suggest: fill with median"). Each suggestion has a **one-click fix** that adds a recipe step.

**3. Prepare (Recipe / step replay, standout):** operations: drop/fill missing (mean/median/mode/value), remove duplicates, cast type, parse dates, rename, drop column, filter rows, cap outliers, derived column (safe formula via `df.eval`, restricted), binning, date parts (year/month/weekday). Every operation becomes a **step in a visible timeline** that you can undo, disable or reorder. Export the recipe as JSON and **replay it on a new file** (it checks that the needed columns exist). Shows a before/after row count.

**4. Visualize:**
- Chart builder: bar, line, area, scatter, histogram, box, pie/donut, heatmap, treemap, map (if lat/lon), with x/y/color/size/aggregation/sort/top-N options
- **Smart chart recommender (standout):** pick 1–3 columns and get ranked chart suggestions with a reason ("Datetime + numeric → line chart shows the trend over time"), as thumbnails you can click
- **NL query (standout, optional):** "average score by school and gender" → LLM gets the schema only (no rows) → returns a ChartSpec JSON → validated → rendered, and the spec is shown so the user can edit it. Without a key it's hidden and the app explains why.
- "Add to dashboard" button

**5. Dashboard:** KPI cards row (sum/mean/count/min/max/distinct, with formatting and optional delta vs. previous period), a 2-column grid of tiles, **global filters** (categorical multiselect, numeric range, date range) applied to all tiles, a cross-filter-like experience through the shared filters. **Save/load** the dashboard as `.pybi.json` (recipe + specs). **Export**: standalone interactive HTML report (Jinja2 + Plotly), CSV of filtered data, PNG per chart.

**6. Auto-insights (standout):** scans the data and writes ranked plain-language findings: strongest correlations, significant trend (linear slope + % change over time), outliers, top/bottom categories and their share (Pareto 80/20), category vs. numeric gaps (group-mean differences), skewness. Each insight has a "show chart" button and can be pinned to the dashboard. Text uses i18n templates (deterministic, no LLM needed, so you can fully explain it).

**7. ML:** pick the target column → **auto-detects the task** (classification if categorical/few unique values, otherwise regression), pick features (sensible defaults, ID-like columns excluded). Models: Linear/Logistic Regression, Decision Tree, Random Forest. Pipeline: impute → scale/one-hot → model, train/test split, optional cross-validation. Results in plain language:
- Regression: R², MAE explained ("on average off by X units"), predicted vs. actual scatter
- Classification: accuracy, F1, confusion matrix, a sentence per class
- Feature importance bar chart + sentence ("*study_hours* is the strongest driver")
- Baseline comparison (predicting the mean or the majority class) so the score has context
- A "What-if" form to predict a single new row, plus batch prediction on an uploaded file and download

**Global:** FR/EN toggle in the sidebar (all strings through `t()`), sidebar dataset status, light theme CSS, help tooltips on every control for non-programmers, `st.cache_data` for performance.

## Build schedule (solo, about 3 weeks; tiers protect the deadline)
| Days | Milestone | Tier |
|---|---|---|
| 1 | Scaffold, requirements, i18n helper, session state, 3 sample datasets | Core |
| 2–3 | loader + profiler + Data page; quality + Quality page | Core |
| 4–5 | transforms + recipe + Prepare page (timeline, undo, JSON export/replay) | Core + Standout |
| 6–7 | charts + ChartSpec + Visualize page; recommender | Core + Standout |
| 8–9 | filters, KPIs, dashboard save/load, HTML/CSV/PNG export | Core |
| 10–11 | ML module + page (auto-task, models, explanations, what-if) | Core |
| 12 | Auto-insights | Standout |
| 13 | NL query (Claude API, schema-only prompt, validation, graceful fallback) | Standout (optional) |
| 14 | Tests incl. `test_generality.py` running the full pipeline on all 3 datasets + 1 unseen public dataset | Quality |
| 15–16 | UI polish, FR translation pass, edge cases (empty df, all-NaN column, 1 row, huge file sampling) | Quality |
| 17–18 | Technical report, AI-use report, README, demo script + rehearse modifications | Deliverables |

**If time runs short, cut in this order:** NL query → map chart → batch prediction → reordering recipe steps.

## AI-use report: start now
Keep `docs/prompts_log.md` from day 1: date, LLM (Claude Opus 5.5 via Claude Code), the prompt, a summary of the output, **what you kept/changed/rejected and why**, bugs found, and how you checked (test or manual check). This is graded. Writing it afterwards is painful and looks less honest.

## Demo preparation (the "modification request")
Rehearse likely requests, which the registry design makes small:
- Add a new chart type (one entry in `charts.py` and one rule in `recommender.py`)
- Add a cleaning operation (one function in `transforms.py`)
- Add a new ML model (one line in the `ml.py` model registry)
- Add a new KPI aggregation or a new insight rule
- Change a translation or a default
Know the data flow by heart: **file → loader → recipe.apply → filters → charts/kpis/ml**.

## Verification
- `pytest` passes: unit tests for each `core/` module plus the end-to-end generality test on 4 datasets from different domains
- `streamlit run app.py`, then manually walk through all 7 pages on each sample dataset
- Save a dashboard, restart the app, load it, and apply it to a *new* file with the same schema → it renders
- Exported HTML report opens offline and stays interactive
- With no API key set: the NL feature hides cleanly and nothing breaks
- Switch the language to FR → no untranslated keys (a test checks that en.json and fr.json have the same keys)
- Screenshots of each dataset go into the technical report as proof of generality
