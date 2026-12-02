# PyBI Studio — Oral Defense & Live Demo Guide (v3)

**Course:** ING4 Data Visualization — Open-Ended Practical Project
**Author:** Abdenour Benkorich
**Format:** about 15–20 min = 5-min live demo + 5-min code walk-through + live modification & Q&A

> Every step and number below was checked against the current build on 2026-12-01 with `sales.csv`.

---

## 0. Before you walk in

```bash
cd visualisation-project
python -m pytest -q                       # expect: 140 passed
cd frontend && npm run build && cd ..     # only if the frontend changed
./run.sh                                  # http://127.0.0.1:8000
```

- One browser window at `http://127.0.0.1:8000`, 100% zoom, a desktop-width window (the layout also works on phones, but the demo reads best wide).
- Refreshing is safe: each page has its own URL (`#/quality`, `#/ml`…) and the data stays loaded on the server.
- Keep a second terminal and your editor open on `core/` and `frontend/src/pages/` for the modification request.
- Backup: an HTML report already exported to the Desktop.

---

## 1. Five-minute demo script

### 0:00–1:00 — Load and profile (Overview → Data & Explorer)

> *"PyBI Studio lets a non-programmer go from a raw file to a dashboard and an honest prediction, on any tabular dataset, without code. All the analytics are in pure Python in `core/`. The React interface only displays what the Python API computes."*

1. Toggle **EN → FR** (top right), then back to EN. Point out that the language changes instantly.
2. **Retail Sales & Profit → Load sample.** The Overview turns into a briefing on `sales.csv` (2,015 × 11): a health ring (99, *Ready to analyse*), the top issues worth fixing, and an analysis path whose next step is highlighted. Say: *"Before any chart, the app tells you whether the data can be trusted."*
3. Click **Data & Explorer** and point out:
   - the detected format chips (CSV, utf-8, separator `,`);
   - **Column Profiles** and **Semantic Schema**: types are *meanings* (number, category, date, identifier), not pandas dtypes. `order_id` is an identifier, so it is never summed or charted.

### 1:00–2:00 — Quality (Data Quality)

1. Health score **99/100**, broken down into completeness, uniqueness, validity and consistency, with weights 40/25/25/10.
2. **Remove 15 duplicate rows → Apply Fix.** Explain that the fix is *added to the recipe*, not applied silently.
3. Point at **"Cap 1 outlier in 'revenue'"**. That one row is an order of 116,290 (the median is 293). Don't fix it yet; it comes back in the ML step.
   Explain: *"Prices are naturally skewed, so a plain Tukey rule would flag 20% of unit prices. On skewed positive columns we also check on a log scale and flag only values that are unusual on both. Prices get zero false alarms; this order is the one real anomaly."*

### 2:00–3:00 — Prepare (Prepare & Recipe)

1. The timeline shows the duplicate step; Original 2,015 → Prepared 2,000 rows.
2. **Formulas & Dates** tab: create `revenue_after_tax = revenue * 0.8` and apply it.
3. Show that a **wrong** formula (e.g. `revenue * nope`) is **refused with the reason**. The recipe never keeps a step that silently does nothing.
4. **Export Recipe:** *"This JSON replays on tomorrow's file with the same columns."*

### 3:00–4:00 — Visualize and Dashboard

1. Visualizations opens on **total revenue by region**. Explain: *"Revenue is summed, but price-like columns are averaged. Summing unit prices would be meaningless."*
2. **Natural Language (NLQ)** tab: type exactly `average revenue by region`. It is parsed into a validated chart spec; only column names are ever sent to an LLM, never data. **Pin to Dashboard.**
3. **Dashboard & KPIs → Generate Starter:**
   - KPIs: Total Records, Total revenue, Average revenue per record, Distinct region.
   - Charts: revenue by region, revenue over time (grouped by month), share of revenue by channel.
4. Click the **North** and **West** chips. Every KPI and chart recalculates.
5. **HTML** export: open the file to show it is a standalone, offline, interactive report.

### 4:00–5:00 — Insights and ML

1. **Auto Insights:** ranked findings with charts. Pin one.
2. **Machine Learning**, target `customer_satisfaction`, **Train Model**.
   - The red banner reads **"Not useful — don't rely on it"** (R² 0.05 vs 0 for "always guess the average").
   - Say: *"The app tells a non-programmer when NOT to trust a model. That is the most important ML result for a beginner."*
3. Change the target to `revenue` and train. **Because you removed duplicates earlier, expect "weak", with R² around 0.16.** Then use it as the strongest moment of the demo:
   - *"Why so low? It's the order the Quality page flagged: 116,290 when the median is 293. Whether that single row lands in the test set swings R² from 0.0 to 0.98 across random seeds."*
   - Go to **Prepare → Filter Rows**: `revenue` `<` `20000`. Retrain. R² is now 0.95–0.99 on every seed, verdict **useful**.
   - *"One data-quality problem decides whether a model looks useless or excellent. That is why Quality comes before ML."*
   - Pre-empt the follow-up: *"It's that high because revenue is computed from price × quantity × discount, so the model mostly re-learns a formula."*
4. **What-If:** change `quantity` and predict.

---

## 2. "Know your code" Q&A

**Q1. Lifecycle of a dataset from file to screen?**
1. `POST /api/data/upload` (`backend/routers/data.py`) calls `core/loader.load_file`, which detects encoding and separator and returns `raw_df`.
2. `core/profiler.profile_dataframe` and `apply_types` build `typed_df` with semantic types, including the user's overrides.
3. `backend/state.AppSession.recompute_working_df` builds `working_df` with `Recipe.apply(typed_df)`. It is recomputed on every change and never mutated in place.
4. Dashboard requests apply `core/filters.apply_filters`, then `core/charts.build_chart` and `core/kpis.compute_kpi`.
5. The figure goes to the browser as Plotly JSON; `frontend/src/components/charts/PlotlyChart.tsx` only renders it.

**Q2. Why React + FastAPI instead of Streamlit?**
Streamlit re-runs the whole script on every click, and it limits dashboard layout. The rewrite only touched the UI layer because `core/` never imported Streamlit. The cost is a second language. The frontend contains no analytics, so every number can be explained in Python.

**Q3. Why semantic types instead of pandas dtypes?**
`int64` doesn't say whether a column is a measure, a code or a yes/no flag. Charts, KPIs and ML reason on meaning, so the app never averages an ID or scatters a postal code.

**Q4. How do formulas avoid running arbitrary code?**
`core/transforms._validate_safe_formula` parses the formula with `ast` and only allows arithmetic nodes. There are no calls, attributes or imports. Exponents must be small constants, so `9**9**9**9` can't freeze the server. Column names with spaces go in backticks.

**Q5. How do you know a model is any good?**
Every metric is compared with a dummy baseline (`DummyRegressor(mean)` / `DummyClassifier(most_frequent)`). Classification is ranked by macro-F1, not accuracy, because a sensor model that always says "no failure" is 95% accurate and useless. Splits are stratified. The verdict summarises all of this in plain words (`core/ml._regression_verdict` and `_classification_verdict`).

**Q6. Why permutation importance instead of SHAP?**
It is built into scikit-learn, works with any model, has no heavy dependency, and is easy to explain: *"shuffle this column; how much worse does the model get?"*

**Q7. Is there data leakage?**
Scaling and encoding are inside the sklearn `Pipeline`, fitted on the training split only. A chronological split is available for time data. Target leakage through features (revenue from price × quantity) is a data issue the user must judge; the guide warns about it.

**Q8. How does the HTML report work offline? Is it safe?**
`core/report.py` renders a Jinja2 template with **autoescape on**. Plotly figures are embedded as `<div>`s, with plotly.js loaded from a CDN. A malicious file name cannot inject script (see `tests/test_regressions.py::test_html_report_escapes_user_content`).

**Q9. What are the limits?** (say them before being asked)
- One session per server, with no authentication; it binds to localhost only.
- Desktop-only layout, and no URL routing.
- The offline NLQ parser understands simple English patterns only.

---

## 3. Rehearsed live modifications (all tested on 2026-12-01)

Each recipe below was applied to a copy of the repo and verified: the API call returned 200 and `tsc --noEmit` passed. Run `python -m pytest -q` after any change.

### M1. New chart type: 2D density heatmap (backend only; the UI picks it up from the catalog)

`core/chart_catalog.py`: add the entry before `# ---- RELATIONSHIP (4) ----`:
```python
    {
        "id": "density_heatmap",
        "name": "2D Density Heatmap",
        "category": "Relationship",
        "dataNeeded": "Numeric (X) + Numeric (Y)",
        "keywords": "density 2d histogram heatmap concentration",
        "guide": "Counts how many rows fall in each X/Y cell; darker cells hold more rows.",
        "importance": "Readable even with thousands of points, where a scatter plot becomes a blob.",
    },
```
`core/charts.py`: add the branch just before `# 2. Raw / Distribution charts (box, violin, ...)`:
```python
    if c_type == "density_heatmap":
        fig = px.density_heatmap(work_df, x=x, y=y, title=title, color_continuous_scale="Blues")
        return fig, []
```
Result: the Visualizations dropdown now lists 35 charts.

### M2. New KPI aggregation: 90th percentile

`core/kpis.py`, in `compute_kpi`, next to `elif agg == "std":`:
```python
            elif agg == "p90":
                val = float(num_s.quantile(0.9))
```
`frontend/src/pages/DashboardPage.tsx`: add `"p90"` to the list `["count", "sum", "mean", "median", "p90", "std", "min", "max", "distinct"]`.

### M3. New ML algorithm: k-Nearest Neighbours

`core/ml.py`:
```python
from sklearn.neighbors import KNeighborsClassifier, KNeighborsRegressor   # with the other imports
```
In `_normalize_model_key`, add `"knn": "knn",` to **both** mapping dicts (regression and classification).

In `_build_estimator`, before each `gradient_boosting` branch:
```python
        if canonical_name == "knn":            # regression block (8 spaces)
            return KNeighborsRegressor(n_neighbors=7), "k-Nearest Neighbours Regressor"
    if canonical_name == "knn":                # classification block (4 spaces)
        return KNeighborsClassifier(n_neighbors=7), "k-Nearest Neighbours Classifier"
```
`frontend/src/pages/MLPage.tsx`: append `{ id: "knn", label: "k-Nearest Neighbours Regressor" }` to `REG_MODELS`, and the classifier entry to `CLF_MODELS`.

Talking point: scaling already happens in the pipeline, which matters a lot for KNN.

### M4. New preparation transform: round a numeric column

`core/transforms.py`: add above `TRANSFORM_REGISTRY` and register it:
```python
def round_column(df: pd.DataFrame, column: str, decimals: int = 0) -> pd.DataFrame:
    """Round a numeric column to a number of decimals."""
    if column not in df.columns:
        raise TransformError(f"Column '{column}' not in dataset")
    res = df.copy()
    res[column] = pd.to_numeric(res[column], errors="coerce").round(int(decimals))
    return res

TRANSFORM_REGISTRY = { "round_column": round_column, ... }
```
`frontend/src/pages/PreparePage.tsx`: add the state `const [roundCol, setRoundCol] = useState("");`. Then, at the end of the **Columns & Text** tab (after the "Normalize Text" card), add:
```tsx
<div className="rounded-lg border p-3 space-y-2" style={{ borderColor: "var(--surface-line)" }}>
  <div className="text-xs font-semibold">Round Numbers</div>
  <div className="flex flex-wrap gap-2">
    <Select value={roundCol} onChange={(e) => setRoundCol(e.target.value)} className="flex-1">
      <option value="">Select column</option>
      {numCols.map((c) => (<option key={c} value={c}>{c}</option>))}
    </Select>
    <Button size="sm" disabled={busy || !roundCol}
            onClick={() => runOp("round_column", { column: roundCol, decimals: 0 })}>
      Round
    </Button>
  </div>
</div>
```
It works with the recipe immediately: the step is replayable, exportable, and refused with an error if it fails.

### M5. Change or add a translated label

`frontend/src/lib/i18n.ts` has two objects, `en` and `fr`, with the same shape. Add the key in **both**, e.g. under `prepare.ops`: `roundNumbers: "Round Numbers"` / `roundNumbers: "Arrondir les nombres"`. Then use `{t.prepare.ops.roundNumbers}`. If the French key is missing, `npx tsc --noEmit` fails, because `t` is typed from both languages.

---

## 4. Known weak spots (don't demo these)

- **NLQ** is a rule parser, not a language model. It handles "measure by dimension", time grains, "A vs B", distributions and top-N, in English and French (e.g. `revenu total par mois`, `nombre de commandes par canal de vente`). Free-form questions ("why did sales drop?") are out of scope.
- **Revenue model without cleaning:** R² depends on where the single 116k order falls in the split. Always show it *with* the filter step from the ML section, never as a raw number.
- **Phone width:** the sidebar doesn't collapse.
- **French UI:** chart names and some selector labels remain in English.
