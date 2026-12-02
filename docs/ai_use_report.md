# 🤖 PyBI Studio — AI-Use Report

**Course:** ING4 Data Visualization — Open-Ended Practical Project  
**Author:** Abdenour Benkorich  
**Project:** PyBI Studio (Self-Service Business Intelligence Web Application)  
**AI Systems Used:** Anthropic Claude Opus 5.5 (`claude-opus-5-5` via Claude Code CLI) & Google Gemini CLI  
**Verification Framework:** `pytest` (140 tests incl. 22 audit regression tests), TypeScript `tsc`, manual browser checks, cross-domain test suite  
**Application version:** 3.0 — FastAPI + React (versions 1–2 used Streamlit; see Phase 10)  

---

## 1. Executive Summary & Academic Integrity Statement

The objective of the ING4 Data Visualization open-ended project is to build an interactive, zero-code Business Intelligence application inspired by Microsoft Power BI, capable of operating across any arbitrary domain (business, education, engineering, healthcare) with zero source code modifications.

In accordance with course guidelines and academic integrity standards, Generative AI was employed as an **accelerator, pair-programmer, and refactoring assistant**, not as an unguided black-box generator. Every architectural decision, schema specification, algorithm choice, and user-interface flow was defined, scrutinized, and verified by the author.

The primary design motto enforced throughout development was:
> *"A polished UI cannot make up for code you cannot explain."*

To uphold this standard:
1. **Zero UI imports in business logic:** All computation resides in pure-Python modules under `core/`, completely decoupled from the UI. This held through the interface rewrite (Streamlit `views/` → FastAPI `backend/` + React `frontend/`): no analytics code had to change.
2. **Declarative JSON specifications:** User interactions (transformations, chart configurations, filters, KPIs, and dashboards) are modeled as declarative Python `dataclasses` serializable to JSON. No arbitrary Python code is generated or executed at runtime.
3. **Verification:** AI-generated functions were validated with automated tests and manual runs on four domain datasets. A later AI-assisted critical audit (Phase 11) showed that many tests only checked that a request returned HTTP 200, and it found real bugs they had missed. Those bugs are documented in Section 5 and now covered by behavioural tests.

This report documents all AI interactions, prompts, generated outputs, rejections/modifications, bug diagnoses, and verification procedures.

---

## 2. Tooling & Prompting Methodology

### 2.1 AI Systems and Interfaces
- **Claude Opus 5.5 (`claude-opus-5-5`):** Utilized via the Claude Code terminal agent for scaffolding, architectural implementation, algorithmic authoring, and documentation generation.
- **Gemini CLI:** Utilized for planning review, verification execution, and completion of remaining milestones.

### 2.2 Prompting Strategy
Rather than issuing broad prompts such as *"create a Power BI clone in Python"*, which produce fragile monolithic scripts, an **iterative, component-based prompting methodology** was enforced:

1. **Schema-First Prompting:** Defining data models (`Step`, `Recipe`, `ChartSpec`, `KPISpec`, `DashboardSpec`) before prompting for implementation code.
2. **Separation of Concerns:** Explicitly prompting for pure-Python computation in `core/` with zero UI dependencies, followed by separate prompts for the UI layer (Streamlit `views/` in v1, FastAPI routers + React pages in v3).
3. **Defensive Programming & Constraints:** Forcing explicit constraints into prompts (e.g., *"Do not use eval(); use Python's `ast` parser to validate formulas"*, *"Do not depend on SHAP; use scikit-learn's permutation_importance"*).
4. **Test-Driven Generation:** Coupling implementation requests with corresponding unit test expectations in `tests/`.

---

## 3. Chronological Interaction Synthesis (Milestone Log)

The development followed an 18-day planned lifecycle, summarized across twelve interaction phases (Phases 1–9 are logged in [`docs/prompts_log.md`](prompts_log.md)).

```mermaid
flowchart TD
    E1["Phase 1: Project Architecture & Plan"] --> E2["Phase 2: Day 1 Scaffold & i18n"]
    E2 --> E3["Phase 3: Day 2 Loader & Profiler"]
    E3 --> E4["Phase 4: Day 3 Data Quality & Health Score"]
    E4 --> E5["Phase 5: Days 4-5 Preparation & Recipe Replay"]
    E5 --> E6["Phase 6: Days 6-7 Charts & Smart Recommender"]
    E6 --> E7["Phase 7: Days 8-9 Dashboard, KPIs & Export"]
    E7 --> E8["Phase 8: Days 10-12 Explainable ML & Insights"]
    E8 --> E9["Phase 9: Days 13-18 NLQ, Generality & Docs"]
    E9 --> E10["Phase 10: v3 pivot to FastAPI + React"]
    E10 --> E11["Phase 11: Critical audit & corrections"]
    E11 --> E12["Phase 12: Fresh-clone fix, Overview & README"]
```

### Phase 1: Problem Ingestion & Master Planning (Entry 1)
- **Prompt:** Provided the course assignment image (`2026-11-05 10.12.17.jpg`) and instructed the AI to formulate an 18-day architectural plan with cutting tiers, standout features, and an oral defense strategy.
- **Output:** `PyBI_Studio_Plan.md` outlining the modular structure (`core/` vs `views/`), declarative JSON specs, four standout features (Recommender, Recipe Replay, Auto-Insights, NLQ), and delivery milestones.
- **Human Decision:** Enforced Streamlit `st.navigation` for runtime i18n titles; added strict fallback tiers (e.g., cutting NLQ if time ran short); rejected monolithic design in favor of pure-Python `core/`.

### Phase 2: Scaffold, i18n & Multi-Domain Synthetic Datasets (Entry 2)
- **Prompt:** Initialize git repository, configure Streamlit entry point with `st.navigation`, establish bilingual translation system (`i18n/`), and create three synthetic domain datasets with realistic anomalies (`sales.csv`, `students.csv`, `sensors.csv`).
- **Output:** `app.py`, `i18n/en.json`, `i18n/fr.json`, `ui/state.py`, `scripts/generate_samples.py`, and initial tests.
- **Human Decision / Fix:** Identified that pandas default NA parsing converted the string `"None"` in `students.csv` (education level) into `NaN`. Renamed to `"No diploma"` to preserve real categories. Adjusted sensor failure rate from 1.8% to 4.4% to ensure viable classification training.

### Phase 3: Data Loader, Profiler & Data Page (Entry 3)
- **Prompt:** Implement `core/loader.py` for automated format, encoding, separator, and decimal sniffing, and `core/profiler.py` for semantic type inference (`numeric`, `category`, `date`, `bool`, `id`, `text`).
- **Output:** Robust file ingestion module, 6-type semantic profiler, `views/data.py` explorer, and unit tests.
- **Human Decision / Fix:** Detected that disabling default NAs (`keep_default_na=False`) broke empty string detection. Added explicit empty strings `""` to the custom missing-value list. Replaced fragile `format_func` lambda calls with `ui/components.translated_choice` to prevent Streamlit `AppTest` evaluation crashes.

### Phase 4: Data Quality & Health Score (Entry 4)
- **Prompt:** Implement `core/quality.py` to assess tabular completeness, uniqueness, validity, and consistency into a 0–100 health score, detect Tukey IQR outliers, and generate 1-click actionable fixes.
- **Output:** Quality scoring engine, `views/quality.py` with Plotly gauge and missingness charts, and test suite.
- **Human Decision:** Designed the deterministic weighting formula:
  $$\text{Health Score} = 0.40 \cdot \text{Completeness} + 0.25 \cdot \text{Uniqueness} + 0.25 \cdot \text{Validity} + 0.10 \cdot \text{Consistency}$$
  Ensured suggestions emit structured dictionaries directly compatible with the Day 4 Recipe engine.

### Phase 5: Preparation Engine & Recipe Replay (Entry 5)
- **Prompt:** Implement `core/transforms.py` with 11 discrete data transformations, `core/recipe.py` for reversible, serializable step pipelines with before/after row diff tracking, and `views/prepare.py` with visual step timeline.
- **Output:** Complete data cleaning engine with JSON export/import and UI timeline.
- **Human Decision / Fix:** The initial formula validator rejected all column expressions with `Disallowed expression node: Load`. Diagnosed that Python's `ast` parser generates `ast.Load()` context nodes for variable access; added `ast.Load` to the safe whitelist.

### Phase 6: Interactive Charts & Smart Recommender (Entry 6)
- **Prompt:** Implement `core/charts.py` for 10 Plotly chart architectures driven by `ChartSpec`, and `core/recommender.py` utilizing deterministic heuristics based on selected column types and cardinalities.
- **Output:** Declarative chart generation module, rule-based recommender, and dual-tab `views/visualize.py`.
- **Human Decision / Fix:** Handled Plotly Express crashes on single-axis inputs by computing frequency counts for Bar, Pie, and Donut charts when only `x` is provided, and returning a clean guidance placeholder when no axes are specified.

### Phase 7: Dashboard, Global Filters, KPIs & Standalone Export (Entry 7)
- **Prompt:** Implement `core/filters.py` for multi-column conjunctive filtering, `core/kpis.py` for single-metric cards, `core/dashboard.py` for full-state `.pybi.json` serialization, and `core/report.py` for Jinja2 standalone HTML report generation.
- **Output:** Multi-tile dashboard with cross-filtering, dynamic KPI builder, and zero-dependency offline HTML report export.
- **Human Decision:** Decoupled HTML report from external server dependencies: embedded Plotly.js via CDN and rendered interactive SVG/HTML fragments directly.

### Phase 8: Explainable Machine Learning & Auto-Insights (Entry 8)
- **Prompt:** Implement `core/ml.py` for auto-task detection, scikit-learn preprocessing pipelines, naive dummy baseline comparisons, permutation importance, and What-If simulation; implement `core/insights.py` for statistical anomaly and pattern mining.
- **Output:** End-to-end explainable ML studio, What-If simulation form, and ranked automated insights feed.
- **Human Decision / Fix:** Rejected black-box SHAP algorithms in favor of permutation feature importance and dummy baselines. Fixed column name mismatches in headless AppTests for `students.csv`.

### Phase 9: Natural Language Queries, Generality Suite & UI Polish (Entry 9)
- **Prompt:** Implement privacy-preserving schema-only NLQ translation (`core/nlq.py`) with offline fallback parser; implement `tests/test_generality.py` executing the end-to-end pipeline across 4 diverse domains; apply modern styling (`assets/style.css`) and achieve 100% i18n parity.
- **Output:** Schema-only NLQ engine, 108 passing automated tests, custom light theme CSS, synchronized `en.json`/`fr.json`.

### Phase 10: Interface Rewrite — Streamlit → FastAPI + React (2026-11-12)
> **TODO (author):** paste the actual prompts used for this phase, from the Claude Code / Gemini session history. They were not recorded in `prompts_log.md`. The brief requires *actual significant prompts*, so do not paraphrase from memory.
- **Prompt:** _[to be filled from session history]_
- **Output:** `backend/` (FastAPI app, session state, 8 routers, Pydantic schemas); `frontend/` (React 18 + TypeScript + Vite + Tailwind, 9 pages, typed API client, EN/FR dictionary, theme provider); `core/chart_catalog.py` (34 chart guides). Removed `app.py`, `views/`, `ui/`, `i18n/*.json`, `assets/style.css` and the Streamlit `AppTest` UI tests.
- **Human Decision:** _[author: state why you chose to leave Streamlit. The technical report §2.1 gives the reasons: full-script reruns on every interaction, limited dashboard layout control, and `core/` already being UI-free.]_
- **Kept / changed:** `core/` reused unchanged. Follow-up commits fixed QualityPage fix-application parameters and added recipe operation aliases.

### Phase 11: Critical Audit and Corrections (2026-12-01)
- **Tool:** Claude Opus 5.5 via Claude Code. It ran one review sub-agent for the backend, one fix sub-agent for ML, and drove the browser to test the UI.
- **Actual prompts (verbatim):**
  1. *"i want you to critisize this project from everything and make sure everything if its working critisize even the ui and ux and design + brand identity"*, followed by *"there is aa picture that has what should be exactly in this project check it too"* (the course brief photo).
  2. *"go for it"*: approval to fix the demo-breaking bugs, make chart defaults meaningful, and repair ML reporting.
  3. *"go on"*: approval to commit the work and rewrite these documents.
  4. *"go on"*: approval to continue with the NLQ parser, the UI/UX findings (routing, phone layout, Quality advice, French) and the brand identity.
- **Generated output (audit):** a prioritized list of findings, each verified by running code where possible.
  - Critical: XSS in the HTML report; server exposed with CORS `*` and no authentication; formula `9**9**9**9` hanging the server.
  - High: failed recipe steps reported as success; type overrides lost; wrong number parsing; misleading ML baselines and summaries.
  - Product: the starter dashboard summed unit prices. The docs still described the deleted Streamlit app.
  - UI/UX: no URL routing, broken phone layout, redundant navigation, partial French translation, no distinct brand identity.
- **Generated output (fixes):** see Section 5, Bugs 7–14, and `tests/test_regressions.py` plus the new tests in `tests/test_ml.py`.
- **Human Decision / Verification:**
  - Reviewed the findings and chose which to fix first (the issues that could break the live demo, plus misleading results).
  - Re-ran the full suite: 125 passed. Ran `tsc` and a production build.
  - Re-checked the dashboard, Visualization and ML pages in a real browser.
  - Replaced the generality numbers in both reports with freshly computed ones (Section 6).
  - Brand direction chosen by the student from two proposals ("Honest analyst", tagline "data you can trust"), and the decision to keep only light/dark mode in Settings.
  - Checked light, dark, a 390 px phone view and French in the browser after the brand refresh: 140 tests passed.

### Phase 12: Fresh-Clone Fix, Overview Redesign and README (2026-12-02, Entries 13–14)
- **Tool:** Claude Opus 5.5 via Claude Code.
- **Actual prompts (verbatim):**
  1. *"what now"*, then *"go on"*: approval of the suggested next steps (push and merge v3, check that the app runs from a fresh clone).
  2. *"enhance the home screen more"*
  3. *"commit and push it"* / *"yes"*: open and merge PR #2 (the student ran the merge command).
  4. *"enhance the repo more with professional readme with the logo and drawings or pictures"*
- **Generated output:**
  - `dev.py`: `ensure_frontend()` installs the frontend packages when they are missing and builds them for `--prod`. The README gained install steps.
  - `HomePage.tsx` rewritten. Without data, it shows a "data you can trust" hero, upload, samples and a 7-step guide. With data, it shows a "Can you trust this data?" briefing (health ring, verdict, sub-scores, top 3 suggestions) and an analysis path that marks finished steps and points to the next one.
  - `frontend/src/lib/quality.ts`: health bands (85 / 65) shared by the Overview and Quality pages.
  - `README.md` rewritten with a logo banner, real screenshots of the app, two Mermaid diagrams (workflow and architecture), the generality table and the known limitations.
- **Human Decision / Verification:**
  - The health score had always been drawn in green, even when it was low. It now uses teal, amber or red depending on its band, so the colour matches the "honest analyst" brand.
  - Auto-insights were rejected for the home page: their text is English-only, and computing them on every visit adds about 1 s.
  - Every number in the README was checked against the code or the technical report. Two wrong first-draft claims were corrected: the LLM replaces the offline NLQ parser when a key is set (it is not a fallback), and the list of problems the sample generator injects.
  - Tested from a fresh clone in a new virtual environment: dev mode and `--prod` both start. 140 tests passed, `tsc` clean, production build OK. The Overview was checked empty and loaded, in light and dark, in EN and FR, and at 390 px.

---

## 4. Critical Evaluation: Kept, Modified, and Rejected

The following matrix documents specific instances where AI proposals were scrutinized and either accepted, altered, or outright rejected:

| Feature / Component | Initial AI Proposal | Human Intervention & Decision | Rationale |
|---|---|---|---|
| **Formula Evaluation** (`derive_column`) | `pandas.DataFrame.eval()` or raw `eval()` | **REJECTED.** Built an AST-based parser whitelisting only arithmetic operators (`+`, `-`, `*`, `/`, `**`, `%`) and variable names. | Prevents arbitrary code execution and injection vulnerabilities. |
| **Model Explainability** | Install `shap` library for SHAP values | **REJECTED.** Implemented scikit-learn's `permutation_importance` and dummy baselines. | Eliminates C-dependency installation failures and produces intuitive percentage-drop metrics for non-programmers. |
| **NL Query Execution** | Prompt LLM to output executable Python/pandas code | **REJECTED.** Restricted LLM output strictly to `ChartSpec` JSON schemas, parsed through validation before rendering. | Code execution is a major security risk; JSON specs are 100% deterministic, safe, and inspectable by the user. |
| **NL Query Privacy** | Send preview data rows to the LLM | **REJECTED.** Enforced schema-only prompts: only column names and semantic types are sent to the API. | Protects proprietary and sensitive data; works even in HIPAA/GDPR contexts. |
| **Chart Recommendations** | Use an LLM to recommend chart types | **REJECTED.** Implemented deterministic, rule-based heuristics scoring candidate charts from 0 to 100. | Rule-based heuristics run in under 2ms, cost zero API tokens, never hallucinate, and are 100% explainable in an oral defense. |
| **Automated Insights** | Call LLM to summarize data patterns | **REJECTED.** Implemented pure statistical algorithms (Pearson correlation, linear regression slope, Pareto ratios). | Guarantees statistical validity, deterministic outputs, and instant offline execution. |
| **Missing Category Handling** | Default pandas NA replacement | **MODIFIED.** Detected `"None"` as a valid category in education data; added explicit empty string handling. | Prevents silent data corruption and incorrect missingness inflation. |
| **Formula exponent** (`derive_column`) | AST whitelist allowed `ast.Pow` with any operands | **MODIFIED (Phase 11).** Exponent must be a constant in [-10, 10]. | `9**9**9**9` passed validation and froze a server thread. A whitelist of node *types* is not enough; values matter too. |
| **HTML report templating** | `jinja2.Template(...)` without autoescape | **MODIFIED (Phase 11).** `Environment(autoescape=True)`, and the accent colour must be a hex code. | A file named `<img onerror=…>.csv` executed script in the exported report. |
| **ML baseline reporting** | Baseline F1 hard-coded to 0; summary always claimed to "beat" the baseline | **MODIFIED (Phase 11).** Real dummy-model metrics, plus a conditional verdict (useful / weak / not useful). | A model that only tied the majority baseline was presented as an improvement. |
| **Chart defaults** | First numeric column, `sum` aggregation | **MODIFIED (Phase 11).** Sum additive measures (revenue), average intensive ones (price, score); bucket dates. | The default chart and starter KPI summed unit prices, which means nothing. |
| **UI State Propagation** | Store transformed DataFrames directly in session state | **MODIFIED.** Implemented pipeline architecture: `get_working_df()` applies `Recipe` dynamically to cached `typed_df`. | Ensures transforms can be toggled, reordered, or undone without irreversible state mutation. |

---

## 5. Technical Errors, Bugs & Diagnostics

During the engineering process, several non-trivial bugs arose from library updates, edge cases, and AI generation mistakes. All issues were isolated via unit tests and resolved as documented below:

### Bug 1: Disallowed Expression Node in AST Formula Validator
- **Symptom:** Unit test `test_derive_column` failed with `ValueError: Disallowed expression node in formula: Load`.
- **Root Cause:** The AI generated an AST whitelist containing `ast.BinOp`, `ast.UnaryOp`, `ast.Name`, and `ast.Constant`, but omitted `ast.Load`. In Python's AST grammar, accessing any variable name generates an `ast.Name(ctx=ast.Load())` child node.
- **Resolution:** Added `ast.Load` to the permitted AST node tuple in `core/transforms.py`.

### Bug 2: NumPy 2.0+ Boolean Array Quantile Subtraction Error
- **Symptom:** `assess_quality()` threw `TypeError: numpy boolean subtract, the '-' operator, is not supported` on datasets containing boolean flags.
- **Root Cause:** NumPy 2.0+ deprecates the subtraction operator on boolean dtypes. In `core/quality.py`, `clean.quantile(0.75) - clean.quantile(0.25)` was executed across all numeric columns without explicitly filtering out booleans (which pandas classifies as numeric subtypes).
- **Resolution:** Explicitly excluded `bool` dtypes prior to calculating IQR outlier bounds and cast candidate series to `float`.

### Bug 3: Plotly Wide-Form Processing Crash on Empty Axes
- **Symptom:** Plotly Express threw `ValueError: Plotly Express cannot process wide-form data with columns of different type` when a user opened the chart builder without selecting both X and Y axes.
- **Root Cause:** Passing `x=None` or `y=None` to `px.bar` causes Plotly to attempt wide-form multi-column plotting across the entire DataFrame.
- **Resolution:** Updated `core/charts.py` to inspect axis configurations: if only a single categorical axis is provided, it automatically groups and computes value frequencies. If neither axis is provided, it returns an empty, annotated guidance figure.

### Bug 4: Color Column Dropped During Frequency Aggregation
- **Symptom:** In `core/charts.py`, single-axis bar charts with a breakdown `color` dimension threw `KeyError: 'color_column'`.
- **Root Cause:** The frequency counting logic grouped solely by `[x]` and dropped the `color` column from the aggregated intermediate DataFrame.
- **Resolution:** Modified the grouping logic to group by `[x, color]` when a color dimension is specified, and added defensive checks setting `color = None` if the column does not exist in the plot DataFrame.

### Bug 5: Recommender Deadlock on Datetime + Identifier Columns
- **Symptom:** `recommend_charts()` returned an empty list `[]` when evaluating a timestamp and an ID column.
- **Root Cause:** The heuristic rule set lacked an explicit pattern for temporal sequences of discrete entity IDs.
- **Resolution:** Added a dedicated rule recommending Grouped Count Bar charts for temporal ID sequences, and established a universal fallback rule ensuring at least one valid chart recommendation is always provided.

### Bug 6: Headless Streamlit AppTest Execution Failure in ML Page
- **Symptom:** Headless UI test `test_ml_page_training` failed with `ValueError: features study_hours not in dataframe`.
- **Root Cause:** The test script supplied placeholder column names (`'study_hours'`, `'attendance'`) that did not match the generated dataset (`'study_hours_week'`, `'attendance_rate'`).
- **Resolution:** Synchronized test column parameters with the exact dataset schema and modified `views/ml.py` to automatically fall back to `recommended_features` when the multiselect widget is empty.

### Bug 7: Failed Recipe Steps Reported as Success (Phase 11)
- **Symptom:** A `math_op` on the column `Unit Price` returned `{"success": true}`, but no column was created.
- **Root Cause:** The generated formula `Unit Price * 2` is a syntax error. `Recipe.apply()` recorded the failure, but `recompute_working_df()` discarded the results and the route returned success anyway.
- **Resolution:** Store per-step errors in the session. Roll back and return HTTP 400 when a new step fails. Quote column names with backticks.

### Bug 8: Semantic Type Overrides Lost After Any Recipe Step (Phase 11)
- **Root Cause:** `active_profiles` compared the cleaned column's dtype with the *raw* dtype saved in the profile. Every converted column looked "changed" and was re-inferred.
- **Resolution:** Compare against the dtype in `typed_df` instead.

### Bug 9: Number Parsing Corrupted Thousands Separators (Phase 11)
- **Symptom:** `"1,234"` became `1.234` and `"1.234,56"` became `1.23456`.
- **Resolution:** In each value, the last separator is the decimal mark. A comma is treated as a thousands separator only if every comma-only value in the column has 3-digit groups.

### Bug 10: Report XSS, Open CORS and Formula Denial of Service (Phase 11)
- See the Section 4 table. Fixed with autoescaping, a localhost-only bind, restricted CORS and the exponent limit.

### Bug 11: Non-ASCII File Names Broke Downloads (Phase 11)
- **Symptom:** Exporting `données.csv` returned HTTP 500.
- **Root Cause:** HTTP headers are Latin-1 only.
- **Resolution:** An RFC 5987 `filename*=UTF-8''…` header with an ASCII fallback.

### Bug 12: One Malformed Filter Broke the Whole Dashboard (Phase 11)
- **Symptom:** After `numeric_range ["abc"]` was saved, every dashboard request returned HTTP 500 until the filters were cleared.
- **Resolution:** Filters are validated when saved (HTTP 400 with a clear message). Dates on time-zoned columns are handled.

### Bug 13: Chart Crash When the Same Column Is Used Twice (Phase 11)
- **Symptom:** X = Y or colour = Y gave `cannot insert …, already exists`.
- **Resolution:** The aggregated column is renamed when it collides with a grouping column.

### Bug 14: Misleading ML Evaluation (Phase 11)
- **Symptom:** On a target with 4% positives, 14 of 30 random seeds produced a test set with no positives at all, and the summary said the model "beats" a baseline it only tied.
- **Resolution:** Stratified splits, real baseline metrics, macro-F1 ranking, a verdict banner, an honest "importance unavailable" message, and what-if inputs converted to the training data types.

### Bug 15: App Failed to Start From a Fresh Clone (Phase 12)
- **Symptom:** On a fresh clone, `./run.sh` stopped with "Frontend exited with code 127".
- **Root Cause:** Nothing installed the frontend's npm packages, and the README never told the user to.
- **Resolution:** `dev.py` now runs `npm install` when `frontend/node_modules` is missing, and `npm run build` when `--prod` has no build. Verified from a fresh clone.

---

## 6. Verification & Quality Assurance Architecture

Verification was not conducted as an afterthought, but as an integral gating mechanism across every milestone:

```
Total Test Suite: 140 passed in ~21s   (python -m pytest -q)
├── test_loader.py (16)        ├── test_profiler.py (18)     ├── test_quality.py (6)
├── test_recipe.py (8)         ├── test_charts.py (5)        ├── test_dashboard.py (4)
├── test_ml.py (13)            ├── test_insights.py (5)      ├── test_nlq.py (5)
├── test_samples.py (4)        ├── test_i18n.py (1)          ├── test_generality.py (4)
├── test_api.py (11)           ├── test_v3_api.py (5)
└── test_regressions.py (20)   — one behavioural test per bug found in the Phase 11 audit
Frontend: `tsc --noEmit` clean; production build verified; pages checked in a real browser.
(The 34 Streamlit AppTest UI tests were removed with the Streamlit interface in Phase 10.)
```

### Generality Verification Across Four Domains
`tests/test_generality.py` runs the full lifecycle (ingest → profile → quality → clean → chart → filter → KPI → insights → ML) on four domains without any domain-specific code.

> **Correction:** earlier versions of this report gave figures (e.g. sales 2,000 × 9 rows, sensors "98.2% accuracy vs 95.6%") that did not match the current data or code. The table below was recomputed on 2026-12-01 with a random forest on all recommended features.

| Domain | Rows × Cols | Health | Target | Model vs baseline | Verdict |
|---|---|---|---|---|---|
| Business (`sales.csv`) | 2,015 × 11 | 99 | revenue | R² 0.973 vs 0.000 | useful* |
| Education (`students.csv`) | 1,000 × 12 | 99 | final_score | R² 0.791 vs 0.000 | useful |
| Engineering (`sensors.csv`) | 5,760 × 8 | 100 | failure | macro-F1 0.576 vs 0.489 | not useful |
| Healthcare (`patients.csv`, generated) | 300 × 9 | 100 | recovery_status | macro-F1 0.278 vs 0.278 | not useful |

\*Revenue is generated from price × quantity × (1 − discount) × growth, so a high R² is expected and not impressive. The value is also unstable: one 116k order swings R² between 0.0 and 0.98 across random seeds, and filtering it out gives 0.95–0.99 on every seed (found while verifying the demo script in Phase 11). The "not useful" verdicts are correct: the sensor model mostly misses the rare failures, and the healthcare target is random.

---

## 7. Oral Defense Readiness & Intellectual Ownership

The author possesses full intellectual ownership of every line of code in PyBI Studio. During the oral defense and live demonstration, the author is prepared to:

1. **Explain Any Code Segment On Demand:** Walk through the data flow from `raw_df` to `typed_df`, dynamic `Recipe` application, conjunctive filtering, and view rendering.
2. **Demonstrate Design Choices:** Articulate why semantic types supersede pandas storage dtypes, why declarative JSON specs provide security and reusability, and why permutation importance provides intuitive model explainability.
3. **Perform Live Code Modifications:** Execute professor-requested modifications live (e.g., a new chart type, cleaning transform, KPI metric or ML algorithm). Most changes touch one `core/` function plus, when a new control is needed, one React page. See the rehearsed modifications in the demo guide.

Detailed rehearsal notes, code snippets, and defense Q&A are compiled in [`docs/demo_rehearsal.md`](demo_rehearsal.md).

---

## 8. Conclusion

Generative AI served as an effective engineering multiplier throughout the development of PyBI Studio. However, the system's architectural integrity, security safeguards, algorithmic correctness, and multi-domain robustness are the direct result of strict human oversight, rigorous test-driven design, and uncompromising academic standards.
