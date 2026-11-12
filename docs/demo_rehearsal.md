# 🎯 PyBI Studio — Oral Defense & Live Demo Guide

**Course:** ING4 Data Visualization — Open-Ended Practical Project  
**Author:** Abdenour Benkorich  
**Target Duration:** 15–20 minutes total (5-minute live demo + 5-minute code walk-through + 5–10-minute live modification & defense Q&A)  

---

## 1. Five-Minute Live Demonstration Script

Follow this structured, timed script to showcase all 7 pages smoothly without stalling:

```mermaid
flowchart LR
    M1["Min 1: Ingestion & Profiling (Data)"] --> M2["Min 2: Quality & 1-Click Fixes (Quality)"]
    M2 --> M3["Min 3: Recipe & Replay (Prepare)"]
    M3 --> M4["Min 4: Visuals & Dashboard (Visualize & Dashboard)"]
    M4 --> M5["Min 5: Auto-Insights & Explainable ML (Insights & ML)"]
```

### Minute 0:00 – 1:00 — Data Ingestion & Semantic Profiling (Data Page)
1. **Welcome & Setting the Stage:**
   > *"PyBI Studio is a zero-code Business Intelligence application built in pure Python for non-programmers. It guides the user from raw data to machine learning predictions with no coding required. It runs completely in English and French."*
2. **Action — Toggle Language:** Click the **Language** toggle in the sidebar (`English` $\leftrightarrow$ `Français`). Note that all page titles, metrics, and tooltips update instantly.
3. **Action — Load Sample:** Under **Choose a sample dataset**, select `sales.csv` (Business domain, 2,000 rows).
4. **Point Out Features:**
   - **Auto-Sniffing:** Show the sidebar chips: CSV format, UTF-8 encoding, comma separator, 9 columns.
   - **Semantic Types:** Point to the schema table. Note that columns are categorized by real-world meaning (`Number`, `Category`, `Date / time`, `Identifier`) rather than raw pandas dtypes.
   - **Interactivity:** Open the column explorer expander for `region` and `revenue` to show summary statistics and distribution previews.

---

### Minute 1:00 – 2:00 — Quality Diagnosis & 1-Click Fixes (Quality Page)
1. **Action — Navigate to Quality:** Click **Quality** in the sidebar.
2. **Point Out Features:**
   - **Health Score Gauge:** Show the composite score (e.g., `84 / 100`). Explain that it combines Completeness (40%), Uniqueness (25%), Validity (25%), and Consistency (10%).
   - **Visual Diagnostics:** Point to the horizontal missingness chart showing missing `satisfaction_score` and `region` values, and the duplicate count alert (15 duplicate transactions).
   - **Tukey IQR Outliers:** Point to the outlier breakdown highlighting bulk order spikes in `revenue`.
3. **Action — Apply 1-Click Fixes:**
   - Click **"Apply fix"** on the duplicate rows card $\to$ notification pops up: *"Fix added to recipe: Remove duplicate rows"*.
   - Click **"Apply fix"** on the missing values card for `satisfaction_score` $\to$ adds median imputation.

---

### Minute 2:00 – 3:00 — Data Preparation & Replay Recipe (Prepare Page)
1. **Action — Navigate to Prepare:** Click **Prepare** in the sidebar.
2. **Point Out Features:**
   - **Visual Timeline:** Show the recipe steps already recorded from the Quality page.
   - **Delta Indicators:** Point to `Rows: 2,000 → 1,985 (-15 rows)` showing exact impact.
3. **Action — Add a Transformation:**
   - Go to the **Columns** tab $\to$ select **Add derived column**.
   - Set new column name to `revenue_after_tax`, formula to `revenue * 0.8`.
   - Click **"Add step"** $\to$ new step appears on the timeline, and the preview table instantly shows the new column.
4. **Action — Replayability Demo:**
   - Point to the **"Export Recipe JSON"** button.
   - Explain: *"This recipe is pure declarative JSON. I can export it, upload tomorrow's raw sales export with the same schema, click Import Recipe, and the entire cleaning pipeline replays in milliseconds."*

---

### Minute 3:00 – 4:00 — Smart Visualizations & Executive Dashboard (Visualize & Dashboard)
1. **Action — Navigate to Visualize:** Click **Visualize** in the sidebar.
2. **Smart Recommender Demo:**
   - In the **Smart Recommender** tab, select columns: `category` and `revenue`.
   - Show the recommended charts: **Vertical Bar Chart** (Score 95) and **Donut Chart** (Score 80) with plain-language explanations.
   - Click **"Pin to Dashboard"** on the Bar chart.
3. **Natural Language Query (NLQ) Demo:**
   - Switch to the **Natural Language Query** tab.
   - Enter: `"average revenue by region"` $\to$ click **Generate Chart**.
   - Show that the system parsed the query into a validated `ChartSpec` JSON (schema-only, zero privacy leak) and rendered the chart. Click **"Pin to Dashboard"**.
4. **Action — Navigate to Dashboard:** Click **Dashboard** in the sidebar.
5. **Point Out Features:**
   - **Executive KPIs:** Show Total Revenue, Average Order, and Total Transactions.
   - **Global Cross-Filtering:** Adjust the `region` multiselect to `North` and `West` $\to$ watch all KPI cards and charts recalculate in real-time.
   - **Export Report:** Click **"Download HTML Report"**. Open the downloaded `.html` file in a browser tab to demonstrate that it is a 100% self-contained, offline interactive report with embedded Plotly charts.

---

### Minute 4:00 – 5:00 — Automated Insights & Explainable ML (Insights & ML)
1. **Action — Navigate to Insights:** Click **Insights** in the sidebar.
2. **Point Out Features:**
   - Show ranked findings: Strong correlations ($|r| \ge 0.5$), Pareto 80/20 concentration (top 20% products generating 70% revenue), and group performance gaps.
   - Expand an insight to show the auto-generated chart and click **"Pin to Dashboard"**.
3. **Action — Navigate to ML:** Click **Machine Learning** in the sidebar.
4. **Point Out Features:**
   - **Auto-Task Detection:** Select target `revenue` $\to$ automatically detects **Regression** ($R^2 = 0.94$).
   - Select target `customer_segment` $\to$ automatically detects **Classification**.
   - **Benchmark Against Baseline:** Show that the model is compared to a naive mean-guessing baseline ($R^2 = 0.0$), proving genuine learning.
   - **Feature Importance:** Show the horizontal bar chart and plain-language explanation: *"quantity is the primary driver (+42% impact on error)"*.
5. **Action — What-If Simulation:**
   - Under Step 4 (What-If Simulation), adjust the sliders for `quantity` and `unit_price` $\to$ click **Predict**.
   - Show the instant predicted outcome.

---

## 2. Oral Defense "Know Your Code" Q&A

Be prepared to answer these technical architectural questions:

### Q1: "Walk me through the lifecycle of a dataset from file to screen."
> **Answer:**
> 1. `core/loader.py`: Detects encoding (UTF-8, Latin-1, BOM) and separator (`,`, `;`, `\t`, `|`). Reads into a pandas `raw_df`.
> 2. `core/profiler.py`: Analyzes sample values and infers semantic types (`number`, `category`, `date`, `bool`, `id`, `text`). Produces `typed_df`.
> 3. `ui/state.py` (`get_working_df()`): Applies the current `Recipe` (ordered list of `Step` dataclasses from `core/transforms.py`) onto `typed_df`. Returns `working_df`.
> 4. `core/filters.py`: Applies conjunctive global `FilterSpec` constraints onto `working_df`. Returns `filtered_df`.
> 5. Downstream consumers (`core/charts.py`, `core/kpis.py`, `core/ml.py`) receive `filtered_df` and compute outputs.
> 
> *Key takeaway: The original data is never mutated; transforms are purely functional.*

---

### Q2: "Why do you use semantic types instead of pandas dtypes?"
> **Answer:**
> Pandas dtypes are physical storage representations (`int64`, `float64`, `object`, `category`). They do not convey analytical intent.
> For example:
> - A column with values `1` and `0` might be an `int64` in pandas, but semantically it is a `bool` (Yes/No).
> - A customer ZIP code or employee ID is an `int64`, but calculating an average is meaningless; semantically it is an `id` or `category`.
> 
> Our smart recommender, quality evaluator, and ML pipelines reason about **semantic meaning**, preventing nonsensical charts (like scatter plots of customer IDs).

---

### Q3: "Why did you store everything as declarative JSON specs?"
> **Answer:**
> We modeled `Step`, `ChartSpec`, `FilterSpec`, `KPISpec`, and `DashboardSpec` as Python `dataclasses` with `.to_dict()` and `.from_dict()` serialization.
> 
> This delivers four crucial advantages:
> 1. **Security:** No arbitrary code is generated or executed (unlike systems that run AI-generated Python scripts).
> 2. **Replayability:** A user can clean a dataset once, export the recipe, and re-apply it to new files with the same schema.
> 3. **Generality:** Specs reference column names, making them portable across files.
> 4. **Decoupling:** The UI only edits specs; `core/` only compiles specs into figures or tables.

---

### Q4: "How does your formula evaluation in derive_column prevent arbitrary code execution?"
> **Answer:**
> We strictly avoid `eval()` or `exec()`. In `core/transforms.py`, the `_validate_safe_formula()` function parses the user's expression using Python's standard `ast` (Abstract Syntax Tree) module.
> It enforces a strict whitelist:
> - Allowed nodes: `ast.Expression`, `ast.BinOp`, `ast.UnaryOp`, `ast.Constant`, `ast.Name`, `ast.Load`, and standard operators (`+`, `-`, `*`, `/`, `**`, `%`).
> - Forbidden nodes: Any `ast.Call` (function calls), `ast.Attribute` (method calls or attribute lookups like `__subclasses__`), imports, or control flow statements raise an immediate security error.

---

### Q5: "Why did you choose Permutation Importance over SHAP for ML explainability?"
> **Answer:**
> 1. **Zero External C-Dependencies:** SHAP has complex compiled dependencies that often fail to build across platforms and Python versions (e.g. macOS ARM / Windows).
> 2. **Model-Agnostic & Native:** Permutation importance is built directly into `scikit-learn` (`sklearn.inspection.permutation_importance`).
> 3. **Intuitive Non-Programmer Explanation:** Permutation importance measures how much model error increases when a feature's values are randomly shuffled. We translate this directly into plain language: *"Shuffling 'attendance' increases prediction error by 38%."*

---

### Q6: "Why do you compare your ML models against naive dummy baselines?"
> **Answer:**
> Reporting 95% accuracy in isolation can be dangerously misleading on imbalanced datasets (e.g., if 95% of machine sensors do not fail, a model that always predicts 'no failure' has 95% accuracy with zero real predictive power).
> We train a `DummyClassifier(strategy='most_frequent')` or `DummyRegressor(strategy='mean')` alongside the candidate model. Showing that our sensor model achieves 98.2% vs. the 95.6% baseline immediately proves to a non-programmer that the model provides genuine predictive lift.

---

### Q7: "How does the standalone HTML report work without a web server or Python?"
> **Answer:**
> In `core/report.py`, we use **Jinja2** to compile a self-contained HTML template. We serialize each Plotly chart as an interactive JavaScript `div` via `plotly.io.to_html(include_plotlyjs=False, full_html=False)` and include a single Plotly.js CDN script tag in the HTML head.
> All CSS is embedded inline. Anyone can open the resulting `.html` file locally in Chrome, Safari, or Edge with full hover, zoom, and panning capabilities.

---

### Q8: "How do you ensure user data privacy during Natural Language Queries?"
> **Answer:**
> In `core/nlq.py`, we enforce **schema-only prompt serialization**. We only transmit column names, semantic types, and general request context to the LLM. **Zero data rows or confidential values ever leave the local machine.**
> Furthermore, the LLM is instructed to return strictly a `ChartSpec` JSON object, which is validated before rendering. If no API key is available, PyBI Studio falls back to a deterministic offline heuristic parser.

---

## 3. Rehearsed Live Modification Requests (Code Cheat-Sheet)

During the oral defense, professors will often ask you to make a small live change to prove you wrote and understand the code. Thanks to our modular registry architecture, each change takes less than 2 minutes.

Here are the 6 most common requests with exact file locations and code snippets:

---

### Modification 1: "Add a new chart type (e.g., Violin plot or Funnel chart)"

**Goal:** Add a `Violin` plot to the chart builder.

**Step 1:** Open `core/charts.py`. Find the `chart_type` handling block inside `build_chart()` (around line 180). Add:
```python
    elif spec.chart_type == "violin":
        fig = px.violin(
            plot_df,
            x=spec.x,
            y=spec.y,
            color=spec.color,
            box=True,
            points="all",
            title=title,
            template=template,
        )
```

**Step 2:** Open `core/recommender.py`. Add `"violin"` to the supported chart types list or add a recommendation rule:
```python
    # Recommend Violin when evaluating a Category + Numeric with > 200 rows
    if n_cols == 2 and n_cat == 1 and n_num == 1 and len(df) > 200:
        recommendations.append(
            Recommendation(
                chart_type="violin",
                score=78,
                reason="Category + continuous numeric with rich data points works well as a Violin plot to show density.",
                spec=ChartSpec(chart_type="violin", x=cat_cols[0], y=num_cols[0]),
            )
        )
```

**Step 3:** Open `views/visualize.py`. Add `"violin"` to the chart type selectbox:
```python
CHART_TYPES = [
    "bar", "line", "area", "scatter", "histogram", "box", "violin", "pie", "donut", "heatmap", "treemap"
]
```

---

### Modification 2: "Add a new data preparation transform (e.g., Text trimming or Value clipping)"

**Goal:** Add a transform that strips whitespace from text columns.

**Step 1:** Open `core/transforms.py`. Add the transformation function:
```python
def strip_whitespace(df: pd.DataFrame, column: str) -> pd.DataFrame:
    """Strip leading and trailing whitespace from a text column."""
    if column not in df.columns:
        raise ValueError(f"Column '{column}' not found.")
    df = df.copy()
    if df[column].dtype == object or pd.api.types.is_string_dtype(df[column]):
        df[column] = df[column].astype(str).str.strip()
    return df
```

**Step 2:** In `core/transforms.py`, register it in `TRANSFORM_FUNCTIONS`:
```python
TRANSFORM_FUNCTIONS["strip_whitespace"] = strip_whitespace
```

**Step 3:** In `views/prepare.py`, add a button or form in the **Columns** tab to apply it:
```python
with st.expander("Trim Whitespace"):
    col_to_trim = st.selectbox("Select text column to trim", options=df.columns)
    if st.button("Apply Trim"):
        step = Step(op="strip_whitespace", params={"column": col_to_trim}, description=f"Trim whitespace in {col_to_trim}")
        recipe.add_step(step)
        set_recipe(recipe)
        st.success("Trim step added!")
        st.rerun()
```

---

### Modification 3: "Add a new Machine Learning algorithm (e.g., Gradient Boosting)"

**Goal:** Add `GradientBoostingClassifier` and `GradientBoostingRegressor`.

**Step 1:** Open `core/ml.py`. Add imports at top:
```python
from sklearn.ensemble import GradientBoostingClassifier, GradientBoostingRegressor
```

**Step 2:** In `train_model()`, add them to the model registry dictionaries:
```python
    # Under Regression models:
    elif model_name == "gradient_boosting":
        estimator = GradientBoostingRegressor(random_state=random_state, n_estimators=100)

    # Under Classification models:
    elif model_name == "gradient_boosting":
        estimator = GradientBoostingClassifier(random_state=random_state, n_estimators=100)
```

**Step 3:** In `views/ml.py`, add `"gradient_boosting"` to the model selection radio:
```python
# In Step 2 (Choose model):
if task == "regression":
    model_options = ["linear", "decision_tree", "random_forest", "gradient_boosting"]
else:
    model_options = ["logistic", "decision_tree", "random_forest", "gradient_boosting"]
```

---

### Modification 4: "Add a new KPI aggregation (e.g., Standard Deviation)"

**Goal:** Add `std` to KPI aggregations.

**Step 1:** Open `core/kpis.py`. Add `"std"` handling inside `compute_kpi()`:
```python
    elif spec.aggregation == "std":
        val = series.std()
```

**Step 2:** In `views/dashboard.py`, add `"std"` to the KPI creation aggregation selectbox:
```python
kpi_agg = st.selectbox("Aggregation", options=["sum", "mean", "median", "std", "count", "distinct", "min", "max"])
```

---

### Modification 5: "Add a new automated insight heuristic (e.g., High Skewness Alert)"

**Goal:** Detect highly skewed numeric distributions.

**Step 1:** Open `core/insights.py`. Add the heuristic function:
```python
def find_skewness_insights(df: pd.DataFrame) -> list[Insight]:
    insights = []
    num_cols = df.select_dtypes(include=[np.number]).columns
    for col in num_cols:
        series = df[col].dropna()
        if len(series) > 20:
            skew = series.skew()
            if abs(skew) > 2.0:
                direction = "right-skewed (concentrated at low values with extreme high outliers)" if skew > 0 else "left-skewed (concentrated at high values)"
                insights.append(Insight(
                    title=f"High Skewness in {col}",
                    category="distribution",
                    importance=70,
                    summary=f"The distribution of '{col}' is heavily {direction} (skew = {skew:.2f}).",
                    chart_spec=ChartSpec(chart_type="histogram", x=col, title=f"Distribution of {col}")
                ))
    return insights
```

**Step 2:** In `discover_insights()`, call the new function:
```python
    all_insights.extend(find_skewness_insights(df))
```

---

### Modification 6: "Add or modify a translation key"

**Goal:** Add a new bilingual UI label.

**Step 1:** Open `i18n/en.json`. Add:
```json
"demo_badge": "Live Defense Mode"
```

**Step 2:** Open `i18n/fr.json`. Add the exact matching key:
```json
"demo_badge": "Mode Soutenance Directe"
```

**Step 3:** Use in any view via `t("demo_badge")`.

---

## 4. Checklist for Defense Day

- [ ] **Laptop & Power:** Laptop charger plugged in.
- [ ] **Terminal Ready:** Open terminal inside the project directory:
  ```bash
  source ~/.venvs/pybi-studio/bin/activate
  streamlit run app.py
  ```
- [ ] **Tests Pre-Verified:** Run `pytest` right before entering the room to confirm 100% pass (108 tests).
- [ ] **Browser Prepared:** Single browser window open at `http://localhost:8501`, clean zoom level (100%), sidebar expanded.
- [ ] **Offline Backup:** Keep a pre-generated HTML report (`pybi_report.html`) on your Desktop ready to open immediately if requested.
- [ ] **Confidence & Demeanor:** Speak clearly, keep the 5-minute demo brisk and confident, and smile—the architecture is solid, tested, and 100% your own!
