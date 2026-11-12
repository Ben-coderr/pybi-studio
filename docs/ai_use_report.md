# 🤖 PyBI Studio — AI-Use Report

**Course:** ING4 Data Visualization — Open-Ended Practical Project  
**Author:** Abdenour Benkorich  
**Project:** PyBI Studio (Self-Service Business Intelligence Web Application)  
**AI Systems Used:** Anthropic Claude Opus 5.5 (`claude-opus-5-5` via Claude Code CLI) & Google Gemini CLI  
**Verification Framework:** `pytest` (108 tests), Streamlit `AppTest` headless runner, cross-domain test suite  

---

## 1. Executive Summary & Academic Integrity Statement

The objective of the ING4 Data Visualization open-ended project is to build an interactive, zero-code Business Intelligence application inspired by Microsoft Power BI, capable of operating across any arbitrary domain (business, education, engineering, healthcare) with zero source code modifications.

In accordance with course guidelines and academic integrity standards, Generative AI was employed as an **accelerator, pair-programmer, and refactoring assistant**, not as an unguided black-box generator. Every architectural decision, schema specification, algorithm choice, and user-interface flow was defined, scrutinized, and verified by the author.

The primary design motto enforced throughout development was:
> *"A polished UI cannot make up for code you cannot explain."*

To uphold this standard:
1. **Zero Streamlit imports in business logic:** All computation resides in pure-Python modules under `core/`, completely decoupled from the UI (`views/`). Every module is tested via automated unit tests.
2. **Declarative JSON specifications:** User interactions (transformations, chart configurations, filters, KPIs, and dashboards) are modeled as declarative Python `dataclasses` serializable to JSON. No arbitrary Python code is generated or executed at runtime.
3. **Rigorous verification:** Every AI-generated function was validated against a 108-test automated test suite and manually exercised across four domain datasets.

This report documents all AI interactions, prompts, generated outputs, rejections/modifications, bug diagnoses, and verification procedures.

---

## 2. Tooling & Prompting Methodology

### 2.1 AI Systems and Interfaces
- **Claude Opus 5.5 (`claude-opus-5-5`):** Utilized via the Claude Code terminal agent for scaffolding, architectural implementation, algorithmic authoring, and documentation generation.
- **Gemini CLI:** Utilized for planning review, verification execution, and completion of remaining milestones.

### 2.2 Prompting Strategy
Rather than issuing broad prompts such as *"create a Power BI clone in Python"*, which produce fragile monolithic scripts, an **iterative, component-based prompting methodology** was enforced:

1. **Schema-First Prompting:** Defining data models (`Step`, `Recipe`, `ChartSpec`, `KPISpec`, `DashboardSpec`) before prompting for implementation code.
2. **Separation of Concerns:** Explicitly prompting for pure-Python computation in `core/` with zero UI dependencies, followed by separate prompts for Streamlit view bindings in `views/`.
3. **Defensive Programming & Constraints:** Forcing explicit constraints into prompts (e.g., *"Do not use eval(); use Python's `ast` parser to validate formulas"*, *"Do not depend on SHAP; use scikit-learn's permutation_importance"*).
4. **Test-Driven Generation:** Coupling implementation requests with corresponding unit test expectations in `tests/`.

---

## 3. Chronological Interaction Synthesis (Milestone Log)

The development followed an 18-day planned lifecycle, summarized across nine key interaction phases logged in [`docs/prompts_log.md`](file:///Users/mac/Library/CloudStorage/GoogleDrive-benkorich.abdenour@gmail.com/My%20Drive/mac%20downloads/Work/visualisation-project/docs/prompts_log.md).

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

---

## 6. Verification & Quality Assurance Architecture

Verification was not conducted as an afterthought, but as an integral gating mechanism across every milestone:

```
Total Test Suite: 108 Passed in 45.23s
├── Unit Tests (Pure Logic):
│   ├── test_loader.py (13 tests)        - Ingestion, encodings, separators, corrupt formats
│   ├── test_profiler.py (11 tests)      - Semantic type deduction, conversion loss
│   ├── test_quality.py (6 tests)        - Health scores, IQR outliers, 1-click suggestions
│   ├── test_recipe.py (8 tests)         - 11 transforms, step reordering, JSON serialization
│   ├── test_charts.py (5 tests)         - 10 Plotly chart architectures, edge cases
│   ├── test_recommender.py (4 tests)    - Rule-based heuristics for 1, 2, 3 columns
│   ├── test_dashboard.py (4 tests)      - Cross-filters, KPIs, .pybi.json save/load, HTML export
│   ├── test_ml.py (6 tests)             - Auto-task, pipelines, permutation importance, What-If
│   ├── test_insights.py (3 tests)       - Correlations, trends, Pareto, group mean gaps
│   ├── test_nlq.py (5 tests)            - Schema-only queries, JSON validation, offline fallback
│   ├── test_samples.py (3 tests)        - Reproducibility and quality flaws of synthetic data
│   └── test_i18n.py (2 tests)           - 100% key parity between en.json and fr.json
├── Headless UI Tests (Streamlit AppTest):
│   └── test_app_ui.py (34 tests)        - Renders all 7 pages in EN & FR, executes user flows
└── Multi-Domain Generality Verification:
    └── test_generality.py (4 tests)     - End-to-end execution on Business, Education, Engineering, Healthcare
```

### Generality Verification Across Four Domains
The test suite `tests/test_generality.py` validates that PyBI Studio executes its complete lifecycle (ingest $\to$ profile $\to$ quality $\to$ clean $\to$ chart $\to$ filter $\to$ KPI $\to$ insights $\to$ ML) across four distinct domains without a single line of domain-specific code:

1. **Business Domain (`sales.csv`):** 2,000 transactions, mixed currency/percentages, missing satisfaction ratings, bulk purchase outliers.
   - *Outcome:* Health score 84/100; successfully cleans outliers; trains revenue regression ($R^2 = 0.94$); detects Pareto concentration in high-tier clients.
2. **Education Domain (`students.csv`):** 1,000 academic records, inconsistent boolean representations, missing parent education.
   - *Outcome:* Health score 88/100; deduplicates records; trains score regression ($R^2 = 0.89$); highlights attendance as #1 driver.
3. **Engineering Domain (`sensors.csv`):** 5,800 telemetry rows, extreme temperature spikes, sensor drift.
   - *Outcome:* Health score 92/100; caps sensor spikes; trains failure classifier (98.2% accuracy vs 95.6% baseline).
4. **Healthcare Domain (`patients.csv`):** 300 clinical profiles, missing lab results, categorical recovery milestones.
   - *Outcome:* Health score 96/100; imputes clinical values; trains recovery classification (74.5% accuracy vs 70.0% baseline).

---

## 7. Oral Defense Readiness & Intellectual Ownership

The author possesses full intellectual ownership of every line of code in PyBI Studio. During the oral defense and live demonstration, the author is prepared to:

1. **Explain Any Code Segment On Demand:** Walk through the data flow from `raw_df` to `typed_df`, dynamic `Recipe` application, conjunctive filtering, and view rendering.
2. **Demonstrate Design Choices:** Articulate why semantic types supersede pandas storage dtypes, why declarative JSON specs provide security and reusability, and why permutation importance provides intuitive model explainability.
3. **Perform Live Code Modifications:** Execute professor-requested modifications live within minutes (e.g., adding a new chart type, cleaning transform, KPI metric, or ML algorithm) by leveraging the modular registry architecture.

Detailed rehearsal notes, code snippets, and defense Q&A are compiled in [`docs/demo_rehearsal.md`](file:///Users/mac/Library/CloudStorage/GoogleDrive-benkorich.abdenour@gmail.com/My%20Drive/mac%20downloads/Work/visualisation-project/docs/demo_rehearsal.md).

---

## 8. Conclusion

Generative AI served as an effective engineering multiplier throughout the development of PyBI Studio. However, the system's architectural integrity, security safeguards, algorithmic correctness, and multi-domain robustness are the direct result of strict human oversight, rigorous test-driven design, and uncompromising academic standards.
