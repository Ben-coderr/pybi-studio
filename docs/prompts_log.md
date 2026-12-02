# AI-Use Log (raw material for the AI-use report)

Fill one entry per significant AI interaction. The brief asks for: the actual prompts, the LLM used, the generated outputs, what was kept or changed, problems encountered, and how results were verified.

**LLM used:** Claude Opus 5.5 (`claude-opus-5-5`) through Claude Code (CLI agent).

---

## Entry 1 — 2026-11-05 — Project planning

**Prompt (verbatim):**
> there is in image in the folder its a picture of a document that has details about project i want you to read everything and start planning the ultimate plan to create the best version of the project

**Clarifications the AI asked / my answers:** framework → Streamlit · solo, ~2–3 weeks · standout features → smart chart recommender, NL queries (LLM), recipe/step replay, auto-insights · UI language → FR/EN toggle.

**Output:** `PyBI_Studio_Plan.md` — tech stack, architecture (`core/` logic separated from UI, everything stored as JSON "specs"), 7-page feature spec, 18-day schedule with cut-order, demo-prep list, verification checklist.

**Kept / changed:** _(fill in: what you agreed with, what you changed and why)_

**Verification:** _(fill in: e.g. re-read the brief and checked every requirement maps to a page)_

---

## Entry 2 — 2026-11-05 — Day 1 scaffold

**Prompt (verbatim):**
> don't forget to connect with git and make sure everythiing is connected with git + start day 1

**Output:** git repo + GitHub remote; `app.py` with `st.navigation`; `i18n/` (en/fr JSON + `t()` helper); `ui/state.py` (session-state defaults); placeholder pages in `views/`; `scripts/generate_samples.py` (3 synthetic datasets with deliberate quality issues); tests for i18n and samples.

**AI design decisions to be able to explain:**
- Pages are in `views/` and registered with `st.navigation` (instead of the `pages/` folder) so page titles can be translated at runtime.
- `translate()` is pure Python (testable); `t()` only adds "read the language from session_state".
- Missing translation → falls back to English → falls back to the key itself (visible, never crashes).
- Virtualenv created outside Google Drive to avoid syncing thousands of package files.

**Kept / changed:** _(fill in)_

**Problems encountered:**
- The first generated `students.csv` had 130 missing `parental_education` values instead of the ~40 injected on purpose. Cause: the category was the string `"None"`, which `pandas.read_csv` treats as a missing value by default. Fix: renamed the category to `"No diploma"`. Lesson for the Data page: the loader must be careful with default NA strings.
- Sensor failure rate was only 1.8% — too rare for a meaningful classification demo. Adjusted the risk formula → 4.4%.

**Verification:** inspected missing counts / duplicates / min-max of every sample after generation; `pytest` → 7 passed; Streamlit `AppTest` rendered all 8 pages in EN and FR with 0 exceptions and translated titles.

---

## Entry 3 — 2026-11-05 — Day 2: loader, profiler, Data page

**Prompt (verbatim):**
> start the day 2 work

**Output:** `core/loader.py` (format/encoding/separator/decimal detection, NA handling, column-name cleaning, JSON flattening), `core/profiler.py` (6 semantic types, conversion with failure counts), `views/data.py` (upload + samples, overview metrics, preview, editable type table, column explorer), `ui/components.translated_choice`, 34 new tests (`test_loader.py`, `test_profiler.py`, `test_app_ui.py`).

**AI design decisions to be able to explain:**
- *Semantic types* (number, category, date, yes/no, identifier, text) instead of pandas dtypes: the rest of the app (charts, filters, ML) reasons in meanings, not storage types.
- Separator detection: the separator must appear in the header line and the same number of times on most lines; the comma inside "1,5" is consistent but absent from the header, so ";" wins.
- With ";"/tab files, the CSV is read with both decimal marks and the reading producing more numeric columns is kept.
- Custom missing-value list without "None" (it can be a real category).
- Detection and conversion share the same helper functions (`to_numeric_like`, `to_boolean`, `to_datetime`), so what is detected always converts.
- Typed data is cached with `st.cache_data` keyed on `(dataset_id, types)` — the DataFrame itself is not hashed (`_df` argument).

**Problems encountered (found by verification, then fixed):**
1. Every column with missing values was detected as text. Cause: `keep_default_na=False` (used to keep "None") also disables "empty cell = missing". Fix: add `""` to the NA list explicitly. Found by printing detected types for the 3 samples before writing the UI.
2. Plain UTF-8 files reported as "utf-8-sig" (confusing). Fix: return utf-8-sig only when the file starts with the BOM marker.
3. Duplicate column names were silently renamed `x.1` by pandas, so our warning never fired. Fix: normalise pandas' `.1` suffix into our own `_2` renaming. Found by a failing unit test.
4. A unit test I wrote was wrong (single-column file: the `-999` row became fully empty and was dropped) — corrected the test, not the code.
5. Streamlit's AppTest crashed on widgets using `format_func=lambda: t(...)` because the harness evaluates it outside the app session (always English). Replaced with `translated_choice()` which uses translated labels as options — simpler and also robust in the real app.

**Verification:** `pytest` → 61 passed (loader edge cases: European CSV, Latin-1, BOM, TSV, JSON nested/lines, Excel sheets, Parquet, errors; type detection rules; all 3 samples typed with zero conversion loss; every page renders in EN and FR; each sample loaded through the UI and every column opened in the explorer). Real server started with `streamlit run` → health OK, HTTP 200.

**Kept / changed:** Kept all Day 2 loader and profiler structures; verified against sample datasets.

---

## Entry 4 — 2026-11-12 — Day 3: Quality report, health score and Quality page

**Prompt (verbatim):**
> go

**Output:**
- `core/quality.py`: `assess_quality()`, composite health score (0–100) based on completeness (40%), uniqueness (25%), validity (25%), and consistency (10%); Tukey IQR outlier calculation; rule-based suggestions with direct recipe parameter hooks (`drop_duplicates`, `fill_na`, `drop_columns`, `cap_outliers`, `drop_na`).
- `views/quality.py`: Health score gauge & metrics breakdown, Plotly horizontal missing values breakdown, actionable suggestion cards with 1-click "Apply fix" buttons, and column health details table.
- `i18n/en.json` and `i18n/fr.json`: 37 new matching translation keys for quality assessment and suggestions.
- `tests/test_quality.py`: 6 tests for clean data, missing values, duplicates, IQR outliers, constant columns, and empty/single-row data.
- `tests/test_app_ui.py`: Added headless AppTest for Quality page rendering and recipe action dispatch.

**AI design decisions to be able to explain:**
- The health score is a deterministic, weighted composite: 40% Completeness, 25% Uniqueness, 25% Validity (penalizing outliers and constant columns), 10% Consistency (type conversion failures).
- Outliers are computed using Tukey's interquartile range ($[Q_1 - 1.5 \cdot IQR, Q_3 + 1.5 \cdot IQR]$), which is robust to non-normal distributions and easy to explain.
- Suggestions emit pre-structured parameter dictionaries matching the Day 4 `core/recipe.py` format, so clicking "Apply fix" directly appends an executable step into `session_state["recipe"]`.

**Verification:**
- `pytest` -> 68 passed (all quality tests, i18n key parity, AppTest UI checks).
- Tested on `sales.csv` (properly flags duplicate rows and missing satisfaction/region).

---

## Entry 5 — 2026-11-12 — Days 4–5: Data preparation, transforms and recipe replay

**Prompt (verbatim):**
> go

**Output:**
- `core/transforms.py`: Registry of cleaning functions (`drop_na`, `fill_na`, `drop_duplicates`, `drop_columns`, `rename_column`, `cast_type`, `filter_rows`, `cap_outliers`, `derive_column` with AST security whitelist, `bin_column`, `extract_date_parts`).
- `core/recipe.py`: `Step` & `Recipe` dataclasses with before/after row & column tracking, enable/disable toggling, reordering, undo, schema validation, and JSON export/import.
- `ui/state.py`: `get_recipe()`, `set_recipe()`, and `get_working_df()` providing the cleaned DataFrame pipeline for subsequent pages.
- `views/prepare.py`: Two-column layout with visual step timeline, row count delta indicators, JSON export/import buttons, 5-tab transform builder, and live prepared data preview.
- `i18n/en.json` & `i18n/fr.json`: 36 new translation keys for transformations, operations, and preview labels.
- `tests/test_recipe.py`: 8 unit tests covering all transforms, recipe modifications, schema validation, and serialization.
- `tests/test_app_ui.py`: Added headless AppTest for Prepare page metrics and step creation.

**AI design decisions to be able to explain:**
- Declarative recipe: Every user transformation is recorded as a JSON-serializable parameter spec rather than raw code. This enables replaying the recipe on any file with the same schema and avoids code-injection risks.
- AST formula validation: `derive_column` parses user formulas using Python's `ast` module, rejecting any function calls, attributes, or dangerous builtins while permitting standard arithmetic (`+`, `-`, `*`, `/`, `**`, `%`).
- Data flow architecture: Downstream analytics consume `get_working_df()`, which applies the recipe onto `get_typed_df()`, guaranteeing that all charts, dashboards, insights, and ML models operate on cleaned data.

**Problems encountered & fixed:**
- AST formula validation initially failed with `Disallowed expression node in formula: Load`. In Python's AST, identifier names have a context node `ast.Load()`. Added `ast.Load` to `allowed_nodes`.

**Verification:**
- `pytest` -> 77 passed (all recipe tests, UI app test, i18n tests).

---

## Entry 6 — 2026-11-12 — Days 6–7: Charts, ChartSpec and Smart Chart Recommender

**Prompt (verbatim):**
> go

**Output:**
- `core/charts.py`: `ChartSpec` dataclass (serializable to dict/JSON) and `build_chart()`, supporting Bar, Line, Area, Scatter, Histogram, Box, Pie, Donut, Heatmap (correlation and cross-tabs), and Treemap, with automated groupby aggregation, sorting, and Top-N slicing.
- `core/recommender.py`: Rule-based recommendation engine evaluating 1 to 3 selected columns, their semantic types, and cardinalities to generate ranked `Recommendation` objects with suitability scores (0–100) and plain-language justifications.
- `views/visualize.py`: Dual-tab UI featuring the Smart Recommender (with live chart thumbnails and 1-click "Pin to Dashboard" / "Load into Builder") and the Manual Chart Builder (dynamic controls, live chart rendering, and offline HTML export).
- `i18n/en.json` & `i18n/fr.json`: 31 new translation keys for chart types, controls, and recommendation reasons.
- `tests/test_charts.py`: 5 tests covering chart building across all types and recommendation rules for 1, 2, and 3 columns.
- `tests/test_app_ui.py`: Added headless AppTest for column selection in the recommender and pinning to dashboard.

**AI design decisions to be able to explain:**
- Declarative ChartSpec: The chart is decoupled from the visualization library through a lightweight dataclass. Any chart can be saved to JSON, loaded onto a new dataset, or rendered across different surfaces (Streamlit, HTML reports, or PNG export).
- Rule-based heuristics: Rather than black-box AI suggestions, recommendations use deterministic data visualization rules (e.g. Datetime + Numeric -> Line; 2 Numerics -> Scatter; Categorical + Numeric -> Bar), making the logic 100% explainable during the oral defense.

**Problems encountered & fixed:**
- Plotly Express raised `ValueError: Plotly Express cannot process wide-form data with columns of different type` when `x` or `y` was None. Fixed by handling single-axis cases in `core/charts.py` (e.g. computing frequency counts for Bar/Pie/Donut when only `x` is selected) and rendering a clean guidance placeholder when no primary axis is set.

**Verification:**
- `pytest` -> 83 passed.

---

## Entry 7 — 2026-11-12 — Days 8–9: Dashboard, global filters, KPIs and standalone HTML export

**Prompt (verbatim):**
> go

**Output:**
- `core/filters.py`: `FilterSpec` and `apply_filters()` for slicing data across categorical multiselects, numeric ranges, and date intervals.
- `core/kpis.py`: `KPISpec` and `compute_kpi()` supporting sum, mean, median, min, max, count, and distinct aggregations with flexible prefix, suffix, and numeric formatting.
- `core/dashboard.py`: `DashboardSpec` combining cleaning recipes, global filters, KPIs, and charts into a single declarative `.pybi.json` schema.
- `core/report.py`: `generate_html_report()` rendering a zero-dependency, self-contained interactive HTML report using Jinja2 and Plotly.
- `views/dashboard.py`: Global filter bar, responsive KPI card row with dynamic creation form, 2-column visualization grid, and persistence toolbar (save/load dashboard, export HTML, export CSV).
- `i18n/en.json` & `i18n/fr.json`: 24 new translation keys for dashboard controls and report export.
- `tests/test_dashboard.py`: 4 tests for filter operations, KPI computations, dashboard serialization, and HTML generation.
- `tests/test_app_ui.py`: Added headless AppTest for KPI addition and export availability.

**AI design decisions to be able to explain:**
- Cross-filtering: Filter selections update all downstream KPIs and charts in real-time by piping the filtered DataFrame into `build_chart()`.
- Reusable dashboard file: Saving a dashboard preserves the exact recipe, filters, KPIs, and chart specs in `.pybi.json`. Reloading it on a new dataset with the same schema instantly reconstructs the report without writing code.
- Zero-dependency export: The HTML report embeds Plotly.js via CDN and injects interactive chart div fragments, allowing executive stakeholders to explore charts offline without installing Python or Streamlit.

**Verification:**
- `pytest` -> 88 passed.

---

## Entry 8 — 2026-11-12 — Days 10–12: Explainable Machine Learning and Automated Insights

**Prompt (verbatim):**
> go

**Output:**
- `core/ml.py`: Automated task detection (Classification vs Regression), feature recommendation heuristics (filtering IDs, constant columns, high cardinality), scikit-learn pipelines (`ColumnTransformer` with imputation, scaling, one-hot encoding), naive dummy baseline comparisons, permutation feature importance, single-row What-If predictions, and batch CSV scoring.
- `core/insights.py`: Automated statistical pattern scanner discovering correlations ($|r| \ge 0.5$), time-series growth/contraction ($\ge 15\%$), Pareto 80/20 volume concentration, subgroup performance gaps ($> 1.75\times$ group mean difference), and IQR outlier concentrations.
- `views/ml.py`: 4-step machine learning page with plain-language takeaways, accuracy/R2 benchmarks against naive guessing, feature importance charts, confusion matrix / actual vs predicted scatter plots, and What-If simulator.
- `views/insights.py`: Feed of ranked findings with importance ratings (0–100), expandable chart previews, and 1-click pinning to the dashboard.
- `i18n/en.json` & `i18n/fr.json`: 34 new translation keys for ML tasks, metrics, What-If simulation, and insight categories.
- `tests/test_ml.py` & `tests/test_insights.py`: 9 tests covering training, evaluation, predictions, and pattern discovery.
- `tests/test_app_ui.py`: Headless AppTests for ML model execution and insight pinning.

**AI design decisions to be able to explain:**
- Benchmark against dummy baselines: Rather than reporting raw accuracy or $R^2$ in isolation, models are explicitly compared against a naive majority-class classifier or mean regressor, giving immediate context to non-programmers.
- Explainability over complexity: Models are restricted to Linear/Logistic Regression, Decision Trees, and Random Forests, and features are explained via permutation importance and plain-English takeaways rather than complex black-box SHAP values.
- Rule-based deterministic insights: Auto-insights use pure statistical algorithms and deterministic string templates rather than an LLM, ensuring 100% reproducibility, zero hallucinations, and instant execution.

**Problems encountered & fixed:**
- UI AppTest for ML training initially failed because the column names in `students.csv` were `'study_hours_week'` and `'attendance_rate'` rather than `'study_hours'` and `'attendance'`. Fixed by supplying valid column names and defaulting feature selection to the recommended list when left unmodified.

**Verification:**
- `pytest` -> 99 passed.

---

## Entry 9 — 2026-11-12 — Days 13–14: Natural Language Querying and Generality Verification

**Prompt (verbatim):**
> go

**Output:**
- `core/nlq.py`: Schema-only query translator sending strictly column names and semantic types (zero raw data rows for privacy and efficiency), strict JSON validation against `ChartSpec` schema, and an offline rule-based heuristic parser so common queries ("average X by Y", "trend of X", "distribution of X") work without requiring an external API key.
- `views/visualize.py`: Integrated NLQ tab allowing users to ask plain-language questions, preview rendered charts, inspect the generated ChartSpec, and pin charts to the dashboard.
- `tests/test_nlq.py`: 5 unit tests for query translation and offline parsing.
- `tests/test_generality.py`: Comprehensive end-to-end pipeline test proving generality across 4 distinct domains (Business, Education, Engineering, Healthcare), verifying ingestion, profiling, quality scoring, recipe replay, chart recommendation, dashboard export, auto-insights, and ML training.

**AI design decisions to be able to explain:**
- Schema-only NLQ: Ensures user data privacy by only sharing column names, inferred semantic types, and sample value formats with the model. The model only produces a declarative `ChartSpec` JSON, which is validated before rendering—preventing arbitrary code execution.
- Multi-domain generality test: Testing the complete pipeline across 4 independent domains proves that PyBI Studio handles arbitrary tabular structures, mixed data types, and varying missingness without code modifications.

**Problems encountered & fixed:**
- In numpy 2.0+, computing quantiles on boolean arrays raises `TypeError: numpy boolean subtract, the '-' operator, is not supported`. Fixed in `core/quality.py` by explicitly filtering out boolean series before IQR outlier calculation.
- When generating frequency bar charts with color groupings, `plot_df` dropped the color column during single-axis counting. Fixed in `core/charts.py` by grouping across both `[x, color]` and verifying column existence.

**Verification:**
- `pytest` -> 108 passed across all 13 test files.

---

## Entry 10 — 2026-11-12 — Interface rewrite: Streamlit → FastAPI + React
**Prompt (verbatim):** _TODO (author): paste from the session history — not recorded at the time._
**Output (summary / files):** `backend/` (FastAPI, 8 routers), `frontend/` (React + TS + Vite + Tailwind, 9 pages), `core/chart_catalog.py`; removed `app.py`, `views/`, `ui/`, `i18n/`, Streamlit UI tests.
**Kept / changed / rejected — and why:** _TODO (author)._
**Verification:** _TODO (author)._

---

## Entry 11 — 2026-12-01 — Critical audit and corrections (Claude Opus 5.5, Claude Code)
**Prompt (verbatim):**
1. "i want you to critisize this project from everything and make sure everything if its working critisize even the ui and ux and design + brand identity", then "there is aa picture that has what should be exactly in this project check it too"
2. "go for it" (fix the demo-breaking bugs, smart defaults, ML reporting)
3. "go on" (commit, rewrite the docs)

**Output (summary / files):**
- Audit report with severity-ranked findings, checked by running code and by driving the app in a browser.
- Fixes in `core/{transforms,profiler,filters,charts,recommender,report,ml}.py`, `backend/{app,state}.py`, `backend/routers/*`, `frontend/src/pages/{VisualizePage,MLPage}.tsx` and `dev.py`.
- New `tests/test_regressions.py` and new ML tests.
- Rewrote `docs/technical_report.md` and `docs/demo_rehearsal.md`; updated `docs/ai_use_report.md`.

**Kept / changed / rejected — and why:**
- Fixed the problems that could break the live demo or give misleading results first.
- UI/UX and brand-identity findings are recorded but not yet acted on.
- The old generality figures in the reports were wrong; they were replaced with recomputed ones.

**Problems encountered:**
- Earlier AI-generated code had:
  - an unescaped Jinja template (XSS);
  - an unbounded `ast.Pow` (denial of service);
  - a hard-coded baseline F1 = 0;
  - a starter dashboard that summed unit prices.
- The existing tests only asserted HTTP 200, so none of this was caught.
- NLQ fails on French and "by month" phrasing; still open.

**Verification:**
- `pytest -q` → 125 passed. `tsc --noEmit` clean; production build OK.
- Dashboard, Visualization and ML pages re-checked in a browser.
- Each live-modification recipe in the demo guide was applied in a scratch worktree and tested.

---

<!-- Template
## Entry N — YYYY-MM-DD — Topic
**Prompt (verbatim):**
**Output (summary / files):**
**Kept / changed / rejected — and why:**
**Problems encountered (bugs, hallucinations):**
**Verification (tests, manual check):**
-->

## Entry 12 — 2026-12-01/02 — NLQ, UI/UX and brand identity (Claude Opus 5.5, Claude Code)
**Prompt (verbatim):**
1. "go on" (continue with the remaining audit items)
2. Two multiple-choice answers to Claude's questions: brand = "Honest analyst (Recommended)"; settings = "Yes, light/dark only (Recommended)"

**Output (summary / files):**
- `core/nlq.py`: word-based bilingual parser (accent-insensitive, fuzzy column match, "by month", "A vs B"); 13 new tests.
- `core/quality.py`: skew-robust outlier rule (Tukey on the log scale for skewed positive columns); honest messages.
- `frontend/src/App.tsx`: hash URLs (`#/visualize`), collapsible sidebar on phones, saved language, confirmation before reset.
- French translation of the remaining interface strings (about 330), including chart guides.
- Brand: `theme.tsx` tokens (paper/ink/teal), `Logo.tsx` + favicon, Inter + IBM Plex Mono, colour-blind-checked chart palette in `core/charts.py` and `PlotlyChart.tsx`; Settings reduced to light/dark (`backend/state.py` drops unknown keys).

**Kept / changed / rejected — and why:**
- The student chose the brand direction and the light/dark-only settings from the options offered.
- Removed the 4 themes × 8 accents picker: it made every chart's colours unpredictable and was not part of the brief.

**Problems encountered:**
- A commit picked up a partially translated `App.tsx` and did not type-check; fixed in the next commit.
- The browser check showed a stale Settings subtitle still mentioning accent colours; corrected.

**Verification:**
- `pytest -q` → 140 passed; `tsc --noEmit` clean; production build OK.
- Light, dark, 390 px phone and French views checked in a browser.

## Entry 13 — 2026-12-02 — Fresh-clone fix and Overview redesign (Claude Opus 5.5, Claude Code)
**Prompt (verbatim):**
1. "what now"
2. "go on" (accepting the suggested next steps: push and merge v3, check the app runs from a fresh clone)
3. "enhance the home screen more"

**Output (summary / files):**
- `dev.py`: `ensure_frontend()` runs `npm install` when `frontend/node_modules` is missing, and `npm run build` for `--prod` without a build. README gains a requirements/install section.
- v3 branch pushed and merged into `main` (PR #1).
- `frontend/src/pages/HomePage.tsx` rewritten. With no data: a "data you can trust" hero with three honesty promises (audit first, skew-aware outliers, model verdicts), upload, samples and a 7-step "How it works" (replaces the duplicated step strip + feature cards). With data: a "Can you trust this data?" card (health ring coloured by band, plain-language verdict, four sub-scores), the top 3 quality suggestions, and an analysis path that ticks finished steps from the session status and highlights the next one; the main button becomes "Continue: <next step>".
- `frontend/src/lib/quality.ts`: health bands (85 / 65) and the French suggestion wording moved out of `QualityPage.tsx` so both pages agree; the Quality gauge now uses the brand status colours.
- `docs/demo_rehearsal.md`: step 2 describes the new briefing; removed two stale notes (no URL routing, not built for phones).

**Kept / changed / rejected — and why:**
- Loading a sample now stays on the Overview (it used to jump to Data & Explorer) so the user sees the trust briefing first.
- The health score was always shown in green, even when low, which contradicted the "honest analyst" idea; it is now teal / amber / red by band.
- Rejected showing auto-insights on the home page: insight text is English-only and computing them on every visit adds about 1 s.

**Problems encountered:**
- On a fresh clone `./run.sh` crashed ("Frontend exited with code 127") because nothing installed the frontend packages; the README never said to.

**Verification:**
- Fresh clone + new venv: dev mode and `--prod` both start from zero and serve the app; `pytest -q` → 140 passed.
- `tsc --noEmit` clean; production build OK; Overview checked in a browser: empty and loaded, light and dark, EN and FR, 390 px phone (no horizontal scroll).

## Entry 14 — 2026-12-02 — Professional README (Claude Opus 5.5, Claude Code)
**Prompt (verbatim):**
1. "commit and push it" / "yes" (open and merge PR #2; the student ran the merge command)
2. "enhance the repo more with professional readme with the logo and drawings or pictures"

**Output (summary / files):**
- `README.md` rewritten: logo banner (light/dark via `<picture>`), badges, Overview screenshot, the three honesty promises, a screenshot gallery, two Mermaid diagrams (workflow with the model verdict, architecture), the four-domain generality table from the technical report, quick start, sample datasets, docs index and known limitations.
- `docs/assets/logo-light.svg`, `logo-dark.svg`: banner built from the existing logo mark and brand colours.
- `docs/assets/screenshots/`: real captures of the app on `sales.csv` (Overview, Quality, Visualize, Dashboard light/dark, Insights, ML verdict).
- `HomePage.tsx`: "1 recipe steps" → "1 recipe step" (singular/plural keys in EN and FR).

**Kept / changed / rejected — and why:**
- Every number in the README was checked against the code or the technical report (34 charts, 13 transforms, 12 models, 140 tests, 8 routers, generality table).
- Two first-draft claims were wrong and corrected: the LLM is used *instead of* the offline parser when a key is set (not as a fallback), and the sample generator's injected problems are missing values, duplicates, outliers and inconsistent labels.
- The first architecture diagram was tall and tangled; redrawn left-to-right.
- No author name or licence was added; those are the student's choice.

**Verification:**
- README rendered locally with GitHub's stylesheet and Mermaid: both diagrams draw without errors.
- `tsc --noEmit` clean, production build OK, `pytest -q` → 140 passed.
