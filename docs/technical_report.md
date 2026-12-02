# PyBI Studio — Technical Report

**Course:** ING4 Data Visualization — Open-Ended Practical Project
**Author:** Abdenour Benkorich
**Version:** 3.0 (FastAPI + React web stack)
**Stack:** Python 3.10+, pandas, scikit-learn, Plotly, FastAPI · React 18, TypeScript, Vite, Tailwind CSS · pytest

---

## 1. Problem and target user

BI tools such as Power BI and Tableau are powerful but proprietary. They need a desktop install or a licence, and you have to learn their formula languages (DAX, M). Python has the best open data ecosystem (pandas, scikit-learn, Plotly), but a non-programmer can't use it.

**PyBI Studio** is a zero-code web application that gives a non-programmer (business analyst, teacher, engineer) the full analysis loop on **any tabular file, without changing source code**:

1. **Load:** CSV/TSV/Excel/SQLite/JSON/Parquet, with automatic encoding, separator and number-format detection.
2. **Diagnose:** a 0–100 health score and one-click fixes.
3. **Prepare:** a replayable, auditable cleaning recipe.
4. **Visualize:** 34 chart types, a chart recommender and natural-language queries.
5. **Report:** cross-filtered dashboard, KPI cards, a reusable `.pybi.json` file and a standalone HTML report.
6. **Discover:** automated statistical insights.
7. **Predict:** introductory ML with an honest, plain-language **verdict** on whether the model can be trusted.

The interface is bilingual (English / French).

---

## 2. Design choices and why

| Concern | Choice | Justification |
|---|---|---|
| Analytics engine | **pure Python `core/`** (pandas, numpy, scikit-learn, Plotly) | All computation is in plain functions with no web or UI imports, so every result can be unit-tested and explained line by line. |
| API | **FastAPI** (`backend/`) | A thin layer: each route validates input, calls one `core/` function and returns JSON. Pydantic models document the request contracts, and `/docs` gives a live API explorer. |
| Interface | **React + TypeScript + Vite + Tailwind** (`frontend/`) | See §2.1. |
| Charts | **Plotly** built in Python, rendered by `plotly.js` | Figures are built once in `core/charts.py` and sent as JSON. The same figure is used in the app, the dashboard and the HTML report, so there is one source of truth. |
| ML explainability | **Permutation importance + dummy baselines + verdict** | Avoids the heavy SHAP dependency. Every metric is shown next to a "always guess the average / most common answer" baseline. |
| Persistence | **Declarative JSON specs** | Cleaning steps, charts, filters, KPIs and dashboards are dataclasses that serialize to JSON. This makes them replayable on tomorrow's file and keeps user input from being executed as code. |
| Report export | **Jinja2** (autoescaped) + Plotly CDN | A single offline `.html` file the recipient opens without Python or a server. |
| Visual identity | **"Honest analyst"**: paper `#F7F5F0`, ink `#1C2430`, teal `#0F766E`; Inter + IBM Plex Mono; logo = bar chart + check; tagline "data you can trust" | The product's point is telling users when a result can or cannot be trusted (ML verdicts, robust outliers). Teal is used for "trustworthy", amber and red only for warnings. Chart colours are a fixed 6-colour palette checked for colour-blind separation in light and dark mode; extra groups fold into "Other". Settings offer only light/dark, so every screen and the exported report look the same. |

### 2.1 Why the interface moved from Streamlit to React (v1 → v3)

Versions 1 and 2 used Streamlit. I replaced it on 2026-11-12 because:

- **Interaction model.** Streamlit re-runs the whole script on every widget change. With a 34-chart builder, cross-filters and a recipe timeline, that made the app slow and made state hard to reason about (widget keys, `session_state` callbacks).
- **Layout control.** Dashboards need a grid of tiles, toolbars and side panels that Streamlit's column model handles poorly.
- **Separation stays intact.** `core/` was already UI-free, so the move rewrote the UI layer only. No analytics code changed.

**Trade-off (stated honestly):** the project now spans two languages. To keep it explainable, the frontend holds **no analytics logic**. It collects parameters, calls the API, and displays the returned Plotly JSON and tables. Every number on screen is computed in `core/`.

---

## 3. Architecture

```
Browser (React SPA)  ──HTTP /api/*──►  FastAPI routers  ──►  core/ (pandas, sklearn, plotly)
  pages/*.tsx                            backend/routers/*.py      loader, profiler, quality,
  lib/api.ts (typed client)              backend/state.py          transforms, recipe, charts,
  components/charts/PlotlyChart          (session: raw → typed     recommender, filters, kpis,
                                          → working DataFrame)     insights, ml, report, nlq
```

### 3.1 Data lifecycle

```
uploaded bytes ─load_file()─► raw_df ─profile_dataframe() + apply_types()─► typed_df
typed_df ─Recipe.apply()─► working_df   (re-run on every recipe change, never mutated in place)
working_df ─apply_filters()─► dashboard view  ─► charts / KPIs / report
```

- `typed_df` holds the data with the user's semantic-type overrides applied.
- `working_df` is always recomputed from `typed_df` plus the recipe. That is why steps can be toggled, reordered or undone, and why the "Original vs Cleaned" switch is free.

### 3.2 Repository layout

```
core/        15 pure-Python modules (no web imports)
backend/     app.py (entry, CORS, SPA serving) · state.py (session) · schemas.py · routers/ (8 routers, 57 endpoints)
frontend/    src/pages (9 pages) · src/lib (api client, i18n EN/FR, theme) · src/components
tests/       15 test files, 140 tests
sample_data/ sales.csv · students.csv · sensors.csv
```

---

## 4. Implemented functions

### 4.1 Loading and profiling (`loader.py`, `profiler.py`)

- Detects format, encoding (UTF-8, UTF-8-BOM, Latin-1, CP1252) and separator (`,` `;` `\t` `|`).
- Supports Excel sheets and SQLite tables.
- Read-only `SELECT` queries on SQLite, opened with `mode=ro`.
- **Locale-aware numbers:** `1.234,56`, `1,234.56`, `1 200,50`, `3,5` and `12%` are all parsed correctly. The decimal mark is the last separator in a value. A comma is a thousands separator only when every value in the column has 3-digit groups.
- **Semantic types** (number, category, date/time, yes/no, identifier, free text) replace raw pandas dtypes. The user can override any of them, and overrides survive later recipe steps.

### 4.2 Quality (`quality.py`)

- Health score = 0.40·Completeness + 0.25·Uniqueness + 0.25·Validity + 0.10·Consistency.
- Outliers use Tukey IQR bounds, made robust to skew. On strictly positive, skewed columns (|skew| > 1), Tukey is also applied on a log scale, and a value is flagged only if it is unusual on both scales. On `sales.csv`, plain Tukey flagged 402 normal unit prices (20%) and 290 revenues. The robust rule flags 0 prices and exactly 1 revenue, the real 116,290 anomaly.
- Each one-click fix inserts a step into the recipe; it is never applied silently.

### 4.3 Preparation (`transforms.py`, `recipe.py`)

- **13 operations:** drop/fill missing, drop duplicates, drop/rename columns, cast type, filter rows, cap outliers, derived formula, binning, date-part extraction, replace value, text normalisation.
- **Formulas** are parsed with Python's `ast`, and only arithmetic nodes are allowed. Column names with spaces are written in backticks. Exponents are limited to constants in [-10, 10] so that `9**9**9**9` cannot freeze the server.
- **A failing step is rejected with its error message** and is not added to the recipe. The timeline also shows per-step errors.
- Recipes export and import as JSON and are validated against the new file before replay.

### 4.4 Visualization (`charts.py`, `chart_catalog.py`, `recommender.py`, `nlq.py`)

- **34 chart types** in 6 families, each with a "when to use" guide and its analytical importance.
- **Meaningful defaults.** Additive measures (revenue, sales, quantity) are summed. Intensive ones (price, rate, score, temperature) are averaged, because summing prices is meaningless. Dates are grouped into day/week/month/quarter/year buckets (at most 60 points).
- **Recommender:** rule-based scoring of chart types from column types and cardinality.
- **NLQ:** an offline EN/FR rule parser, plus an optional LLM. Only the schema is sent, never data rows, and the output is a validated `ChartSpec`, never code.

### 4.5 Dashboard and reports (`filters.py`, `kpis.py`, `dashboard.py`, `report.py`)

- Global filters: category chips plus rules (=, ≠, contains, >, <, numeric and date ranges). **Malformed filters are rejected with a clear message**, and time-zoned dates are handled.
- The starter dashboard is generated from the measure and dimension heuristics. For `sales.csv` it gives total revenue, average revenue per record, total revenue by region, revenue over time, and the share of revenue by channel.
- Save and load as `.pybi.json`. Export the filtered data as CSV or the whole dashboard as standalone HTML. **All user text in the report is HTML-escaped.**

### 4.6 Machine learning (`ml.py`)

- 12 supervised models (6 regression, 6 classification) plus K-Means with a 2-D PCA view. Task detection is automatic.
- **Methodology:** preprocessing (scaling, one-hot encoding) sits inside an sklearn `Pipeline` that is fit on the training split only, so there is no leakage. Classification splits are **stratified**. An optional chronological split is available for time data.
- **Honest evaluation:**
  - Every metric is compared with a real dummy baseline.
  - Models are ranked by macro-F1, not accuracy, because accuracy is misleading on imbalanced targets.
  - A **verdict** (useful / weak / not useful) is shown in plain language at the top of the results.
- **Explainability:** permutation importance. If it can't be computed, the UI says so instead of showing fake equal bars.
- **What-if and batch scoring:** inputs are converted to the training data types (dates, numbers, booleans), and an all-empty input is refused.

### 4.7 Insights (`insights.py`)

The insights engine looks for correlations, trends, Pareto concentrations, group gaps, outliers and skewness. Each finding comes with a chart that can be pinned to the dashboard.

---

## 5. Evidence of generality

The same pipeline (load → profile → quality → model → insights) runs unchanged on four domains. The numbers below were produced by running `core/` on 2026-12-01 with a random forest on all recommended features. `patients.csv` is generated inside `tests/test_generality.py`.

| Domain | File | Rows × Cols | Health | Target (task) | Model vs baseline | Verdict | Insights |
|---|---|---|---|---|---|---|---|
| Business | `sales.csv` | 2,015 × 11 | 99 | revenue (regression) | R² 0.973 vs 0.000 | useful | 12 |
| Education | `students.csv` | 1,000 × 12 | 99 | final_score (regression) | R² 0.791 vs 0.000 | useful | 2 |
| Engineering | `sensors.csv` | 5,760 × 8 | 100 | failure (classification) | macro-F1 0.576 vs 0.489 | **not useful** | 3 |
| Healthcare | `patients.csv` | 300 × 9 | 100 | recovery_status (classification) | macro-F1 0.278 vs 0.278 | **not useful** | 4 |

How to read these results:

- **Sales R² is unstable before cleaning.** One order of 116,290 (the median is 293) sits in the data. Depending on whether it falls in the test split, R² ranges from 0.0 to 0.98 across random seeds (0.973 with the default seed). After filtering `revenue < 20000` in the recipe, R² is 0.95–0.99 on every seed. This shows directly why the Quality → Prepare steps come before ML.
- **Even 0.97 is not a modelling achievement.** The sample generator (`scripts/generate_samples.py`) computes `revenue` as `unit_price × quantity × (1 − discount) × growth`. Those columns are features, so the model largely re-learns a formula. A real use would predict revenue from information known before the sale.
- **Sensors:** the model reaches high accuracy only because failures are rare. Its balanced accuracy is close to chance, so the verdict correctly says it misses most failures. Earlier versions reported "98.2% accuracy" without that context.
- **Healthcare:** the generated target is random noise, and the verdict correctly finds nothing to learn.
- Verdicts that say "not useful" are the intended behaviour. The app tells a non-programmer when *not* to trust a model.

---

## 6. Verification

- **140 automated tests** (`pytest -q`, about 21 s):

  | File | Tests | What it covers |
  |---|---|---|
  | `test_loader.py` | 16 | Loading |
  | `test_profiler.py` | 18 | Profiling |
  | `test_quality.py` | 6 | Quality |
  | `test_recipe.py` | 8 | Recipe |
  | `test_charts.py` | 5 | Charts |
  | `test_dashboard.py` | 4 | Dashboard |
  | `test_insights.py` | 5 | Insights |
  | `test_ml.py` | 13 | ML |
  | `test_nlq.py` | 18 | Natural-language queries (EN/FR, time grains, "A vs B") |
  | `test_samples.py` | 4 | Sample data |
  | `test_i18n.py` | 1 | Translations |
  | `test_generality.py` | 4 | 4 domains end to end |
  | `test_api.py` | 11 | API routes |
  | `test_v3_api.py` | 5 | API routes |
  | `test_regressions.py` | 22 | Audit regressions (incl. skewed outliers) |

- **`test_regressions.py`** covers the bugs found in the December audit (§7). Each test asserts the actual behaviour, not just an HTTP 200.
- The frontend is type-checked with `tsc` and every page was checked by hand in a real browser.

---

## 7. Audit and corrections (December 2026)

A critical review of v3 found bugs that the original tests missed, because those tests mostly checked that a request returned HTTP 200. All the issues below are now fixed and covered by regression tests:

| Area | Problem | Fix |
|---|---|---|
| Security | HTML report injected file names, KPI titles and the colour setting unescaped (XSS) | Jinja autoescape; the colour must be a hex code |
| Security | Server on `0.0.0.0` with CORS `*` and no authentication | Bound to `127.0.0.1`; CORS limited to the dev server |
| Security | `9**9**9**9` in a formula froze the server | Exponents limited to small constants |
| Correctness | A failing recipe step reported success and did nothing | Rejected with the error; per-step errors shown |
| Correctness | `"1,234"` was read as 1.234; `"1.234,56"` as 1.23456 | Locale-aware number parser |
| Correctness | Type overrides were lost after any recipe step | Profiles compared against the typed data |
| Correctness | Accented file names broke exports; bad filters broke the dashboard; X = Y crashed charts | RFC 5987 headers; filter validation; column-name collision fixed |
| Usefulness | Default chart summed unit prices by date; starter KPI "Total unit_price" | Measure/dimension heuristics; date bucketing |
| Usefulness | Quality suggested capping 402 "outliers" in unit price, i.e. the normal tail of skewed data | Skew-robust (log-scale) outlier rule |
| Usefulness | NLQ failed in French and on "by month"; matched "vs" inside "canvas" | Word-based bilingual parser, explicit time grains |
| ML | Unstratified splits, fake baseline F1 = 0, "beats baseline" when it only tied | Stratified splits, real baselines, verdict, F1 ranking |

---

## 8. Known limitations

- **Single user.** One in-memory session per server, so two browser tabs share the same dataset. That is fine for a local desktop tool but not for a shared deployment.
- **No authentication.** Mitigated by binding to localhost only.
- **Server messages in English.** The interface is fully bilingual, but some messages generated by the backend (insights, errors) are English only.
- **Large frontend bundle** (about 1.5 MB gzipped), mainly the full Plotly build.

---

## 9. How to run

```bash
pip install -r requirements.txt
cd frontend && npm install && npm run build && cd ..
./run.sh                 # single port: http://127.0.0.1:8000  (API docs at /docs)
python3 dev.py           # hot reload: UI http://localhost:3000, API :8000
python -m pytest -q      # 140 tests
```
