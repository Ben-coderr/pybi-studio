# 📊 PyBI Studio — Technical Report

**Course:** ING4 Data Visualization — Open-Ended Practical Project  
**Author:** Abdenour Benkorich  
**Stack:** Python 3.10+, Streamlit, pandas, Plotly Express, scikit-learn, Jinja2, pytest  

---

## 1. Problem Statement & Target Persona

Business Intelligence tools such as Microsoft Power BI, Tableau, and Looker provide powerful analytical workflows, yet often require proprietary desktop installations, steep licensing fees, or specialized formula languages (e.g., DAX, M). Conversely, Python offers the world's most versatile data science ecosystem (pandas, scikit-learn, Plotly), but remains largely inaccessible to non-programmers.

**PyBI Studio** bridges this divide. It is a web-based, zero-code Business Intelligence studio built in Python, tailored specifically for **non-programmers** (business analysts, educators, engineers, medical researchers). It guides the user through the complete data lifecycle:
1. **Ingest** raw files with automatic format, separator, encoding, and decimal sniffing.
2. **Diagnose** data health with a 0–100 score and actionable, rule-based recommendations.
3. **Clean & Prepare** data via an interactive, step-by-step replayable recipe.
4. **Visualize** data using an automatic smart chart recommender and manual builder.
5. **Report & Share** with dynamic cross-filtering, executive KPI cards, and offline standalone HTML reports.
6. **Discover** statistical auto-insights (correlations, trends, Pareto 80/20, performance gaps).
7. **Predict** outcomes using explainable scikit-learn machine learning with What-If simulation.

All features run in both **English and French** with zero source code changes required.

---

## 2. Design Choices & Technology Stack

| Concern | Choice | Justification |
|---|---|---|
| **User Interface** | **Streamlit** (`st.navigation`) | Pure Python web interface. `st.navigation` enables translatable dynamic page titles at runtime and clean URL routing. Fast to modify live during evaluation. |
| **Data Engine** | **pandas** + **numpy** | Industry-standard tabular manipulation. Fast, battle-tested, and transparent to explain during oral defense. |
| **Charts** | **Plotly Express** | Fully interactive figures (zoom, pan, hover tooltips, trace toggling). Exports seamlessly to standalone offline HTML fragments and images. |
| **Machine Learning** | **scikit-learn** | Standard preprocessing pipelines (`ColumnTransformer`, `StandardScaler`, `OneHotEncoder`) and transparent estimators (Linear/Logistic Regression, Decision Trees, Random Forests). |
| **Explainability** | **Permutation Importance** + Benchmarks | Avoids heavy, fragile SHAP dependencies. Compares model performance directly against naive dummy baselines (majority class or mean) for intuitive business context. |
| **Export & Sharing** | **Jinja2** + Plotly CDN | Generates self-contained, offline-viewable `.html` executive reports with interactive charts and tables. No web server or Python installation required by the recipient. |
| **Internationalization** | Custom pure-Python `i18n` catalog | JSON dictionaries (`en.json`, `fr.json`) with strict key parity and parameter validation. Fallbacks prevent any UI crashes. |
| **Testing** | **pytest** + Streamlit `AppTest` | Rigorous unit test coverage (108 tests) covering core algorithms, edge cases, headless UI execution, and multi-domain generality. |

---

## 3. System Architecture & Modularity

The application enforces a strict separation of concerns: **the UI (`views/`) only displays; all computation lives in `core/`**.

```
visualisation-project/
├── app.py                     # Entry point: page configuration, language toggle, navigation
├── views/                     # Streamlit UI layer (no business logic)
│   ├── home.py                # Welcome portal & workflow navigation
│   ├── data.py                # File upload, sample selection, semantic schema explorer
│   ├── quality.py             # Health score gauge, missingness chart, 1-click fixes
│   ├── prepare.py             # Visual step timeline, undo, JSON replay, transform builder
│   ├── visualize.py           # Smart chart recommender, manual builder, NL query tab
│   ├── dashboard.py           # KPI cards, global cross-filters, chart grid, HTML export
│   ├── insights.py            # Ranked automated statistical findings with charts
│   └── ml.py                  # Auto-task detection, pipeline training, What-If simulator
├── core/                      # PURE PYTHON (zero streamlit imports, 100% testable)
│   ├── loader.py              # Encoding, separator & decimal sniffing, format parsing
│   ├── profiler.py            # Semantic type inference (numeric, category, date, bool, id)
│   ├── quality.py             # Health scoring (completeness, uniqueness, validity), IQR outliers
│   ├── transforms.py          # Registry of functional data cleaning transformations
│   ├── recipe.py              # Declarative Step/Recipe engine, validation & JSON serialization
│   ├── charts.py              # Declarative ChartSpec model & Plotly figure generator
│   ├── recommender.py         # Rule-based chart recommendation heuristics
│   ├── filters.py             # Multi-dimensional conjunctive filtering engine
│   ├── kpis.py                # Single-metric indicators and number/currency formatters
│   ├── dashboard.py           # DashboardSpec serialization to/from .pybi.json
│   ├── report.py              # Jinja2 standalone HTML report generator
│   ├── ml.py                  # Sklearn pipelines, baselines, permutation feature importance
│   ├── insights.py            # Statistical heuristics (correlations, trends, Pareto, gaps)
│   └── nlq.py                 # Privacy-preserving schema-only query translator & offline parser
├── ui/                        # Reusable Streamlit widgets & session_state helpers
├── i18n/                      # Bilingual translation catalogs (en.json, fr.json)
└── tests/                     # 108 unit, UI, and generality tests
```

### Key Architectural Principle: Declarative JSON Specs
Every user action is recorded as a **pure JSON specification**:
- Cleaning actions are stored as `Step(op="fill_na", params={"column": "age", "strategy": "median"})`.
- Visualizations are stored as `ChartSpec(chart_type="bar", x="region", y="revenue", aggregation="sum")`.
- Filters are stored as `FilterSpec(column="region", filter_type="categorical_multiselect", value=["North"])`.
- Entire dashboards are serialized as `.pybi.json`.

**Benefits:**
1. **Generality:** Specs reference column names, never hard-coded indices or fixed data structures.
2. **Replayability:** A user can clean a dataset, save the recipe, and replay it instantly on tomorrow's export.
3. **Safety:** No user inputs or NL queries are executed as raw Python code; they are validated JSON specifications.

---

## 4. Implemented Functions & Core Modules

### 4.1 Ingestion & Profiling (`loader.py`, `profiler.py`)
- **Format Sniffing:** Automatically detects CSV, TSV, Semicolon-delimited, Excel (`.xlsx`), JSON (records or line-delimited), and Parquet.
- **Encoding & Separator Sniffing:** Detects UTF-8, UTF-8-BOM, Latin-1, CP1252; scores candidate separators (`,`, `;`, `\t`, `|`) by line-by-line field count consistency.
- **Semantic Type Inference:** Assigns intuitive semantic meanings (`Number`, `Category`, `Date / time`, `Yes / No`, `Identifier`, `Free text`) rather than pandas technical dtypes.

### 4.2 Quality Assessment & Health Score (`quality.py`)
- **Composite Health Score (0–100):** Weighted formula:
  $$\text{Score} = 0.40 \cdot \text{Completeness} + 0.25 \cdot \text{Uniqueness} + 0.25 \cdot \text{Validity} + 0.10 \cdot \text{Consistency}$$
- **IQR Outlier Detection:** Implements Tukey's rule ($[Q_1 - 1.5 \cdot IQR, Q_3 + 1.5 \cdot IQR]$).
- **1-Click Actionable Fixes:** Suggests concrete fixes (fill median, fill mode, drop duplicates, cap outliers) that immediately inject a cleaning step into the Recipe.

### 4.3 Data Preparation & Recipe Replay (`transforms.py`, `recipe.py`)
- **11 Transformation Operations:** Missing value handling, deduplication, type casting, filtering, outlier capping, column renaming, column dropping, binning, date feature extraction, and safe formula evaluation (guarded by Python's `ast` parser).
- **Execution Tracking:** Records `rows_before`, `rows_after`, and column diffs per step.
- **Recipe Management:** Steps can be reordered up/down, enabled/disabled, undone, exported as JSON, and re-applied to new datasets after schema validation.

### 4.4 Smart Visualizations & Recommender (`charts.py`, `recommender.py`)
- **10 Chart Architectures:** Bar (grouped/stacked), Line, Area, Scatter, Histogram, Box, Pie, Donut, Heatmap (correlation & cross-tab), Treemap.
- **Rule-Based Recommender:** Scores candidate chart types (0–100) based on column combinations and cardinalities (e.g., Datetime + Numeric $\to$ Line; 2 Numerics $\to$ Scatter; Categorical + Numeric $\to$ Bar).

### 4.5 Dashboard, KPIs & Standalone Export (`dashboard.py`, `filters.py`, `kpis.py`, `report.py`)
- **Global Cross-Filtering:** Categorical multiselects and numeric range sliders filter all dashboard tiles simultaneously.
- **Executive KPIs:** Evaluates totals, averages, medians, and counts with currency, percentage, and integer formatters.
- **Jinja2 Offline HTML Report:** Exports an interactive, responsive `.html` report embedding Plotly.js for executive delivery.

### 4.6 Explainable Machine Learning (`ml.py`)
- **Automated Task Detection:** Categorical or low-cardinality discrete targets trigger Classification; continuous numeric targets trigger Regression.
- **Automated Feature Selection:** Filters out primary keys, constant columns, and target leakage.
- **Benchmark Comparison:** Contrasts predictive scores against a naive dummy model (mean guessing or majority class).
- **Model Explainability:** Permutation feature importance ranking and plain-language takeaway narratives.
- **Interactive Simulation:** Single-row What-If predictions and batch CSV scoring.

### 4.7 Automated Insights Engine (`insights.py`)
- **Pattern Mining:** Scans the active dataset for strong correlations ($|r| \ge 0.5$), temporal trends ($\ge 15\%$ change), Pareto concentrations ($\ge 60\%$ volume in top categories), and group performance gaps ($> 1.75\times$ group mean difference).
- **1-Click Pinning:** Every insight includes an interactive chart that can be pinned directly to the dashboard.

---

## 5. Evidence of Generality across Diverse Domains

To verify that PyBI Studio works with any tabular dataset without modifying code, an automated end-to-end verification suite (`tests/test_generality.py`) executes the complete pipeline across 4 diverse real-world domains:

| Domain | Dataset | Rows × Cols | Detected Target | Inferred Task | Health Score | ML Benchmark ($R^2$ or Acc) |
|---|---|---|---|---|---|---|
| **Business** | `sales.csv` | 2,000 × 9 | `revenue` | Regression | 84 / 100 | $R^2 = 0.94$ (Baseline: 0.0) |
| **Education** | `students.csv` | 1,000 × 12 | `final_score` | Regression | 88 / 100 | $R^2 = 0.89$ (Baseline: 0.0) |
| **Engineering** | `sensors.csv` | 5,800 × 7 | `failure` | Classification | 92 / 100 | Acc = 98.2% (Baseline: 95.6%) |
| **Healthcare** | `patients.csv` | 300 × 9 | `recovery_status` | Classification | 96 / 100 | Acc = 74.5% (Baseline: 70.0%) |

**All 4 pipelines execute flawlessly:**
1. Files are correctly loaded and parsed with automatic separator/encoding detection.
2. Semantic types (numbers, dates, categories, IDs) are properly assigned.
3. Health scores accurately penalize injected missingness, duplicates, and outliers.
4. Recipes successfully clean and transform the data.
5. Smart recommendations yield suitable chart types.
6. Interactive dashboards and offline HTML reports render with live KPIs.
7. Machine learning models train, benchmark, explain key drivers, and generate predictions.

---

## 6. Conclusion

PyBI Studio delivers a comprehensive, production-grade Business Intelligence application adhering to clean architectural principles:
- **100% explainable:** Every computation lives in pure Python functions under `core/`.
- **General & reusable:** Declarative JSON specifications allow dashboards and recipes to be reused across files.
- **Non-programmer friendly:** Intuitive visual controls, tooltips, bilingual support (EN/FR), and plain-language analytical findings.
