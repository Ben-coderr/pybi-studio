# PyBI Studio v3.0 — Self-Service BI & Machine Learning Workbench

**PyBI Studio v3.0** is an interactive, zero-code Business Intelligence and Machine Learning web platform built with a **FastAPI** API server, **pandas / scikit-learn / Plotly** analytical engines (`core/`), and a **React + TypeScript + Vite + Tailwind** studio workspace (`frontend/`).

It works directly on any tabular dataset (`CSV`, `TSV`, `Excel .xlsx/.xls`, `SQLite .db/.sqlite`, `JSON`, `Parquet`) without editing code.

---

## Architecture & File Structure

```text
visualisation-project/
├── core/                       # Pure-Python BI, Preparation, Chart, & ML engines
│   ├── loader.py               # Multi-format ingestion (CSV, Excel sheets, SQLite + read-only SQL, JSON, Parquet, exports)
│   ├── profiler.py             # Semantic type inference, Column Profiles, Column Inspector, Correlation Matrix
│   ├── quality.py              # 0–100 Health Score (completeness, uniqueness, validity, consistency) & 1-click fixes
│   ├── transforms.py           # 13 non-destructive row/column/text/outlier/formula/date transforms
│   ├── recipe.py               # Auditable replayable pipeline engine with JSON export/import
│   ├── chart_catalog.py        # 34 chart definitions with guides, analytical importance & search keywords
│   ├── charts.py               # Plotly compiler across 34 chart types + high-cardinality guards + table extraction
│   ├── recommender.py          # Column-signature chart ranking engine
│   ├── nlq.py                  # Bilingual EN/FR Natural Language-to-Chart parser (offline rules + optional LLM)
│   ├── filters.py              # Global cross-filters (chip multiselect, numeric/date ranges, comparison rules)
│   ├── kpis.py                 # KPI aggregation engine (count/(rows), sum, mean, median, std, min, max, distinct)
│   ├── dashboard.py            # .pybi.json portable dashboard spec & serialization
│   ├── report.py               # Standalone offline HTML report generator (light/dark aware, brand palette)
│   ├── insights.py             # Automated pattern discovery (correlations, trends, Pareto, outliers, skew)
│   └── ml.py                   # 12 supervised models, 6-model benchmark, K-Means + 2D PCA, chronological split, What-If & batch CSV
├── backend/                    # Modular FastAPI server
│   ├── app.py                  # App entrypoint, CORS, session reset, static SPA serving from frontend/dist
│   ├── state.py                # Centralized session state, Cleaned/Original toggle, settings persistence
│   ├── schemas.py              # Pydantic request contracts
│   └── routers/                # Domain API routers (data, quality, recipe, charts, dashboard, insights, ml, settings)
├── frontend/                   # React + TypeScript + Vite + Tailwind CSS workspace
│   └── src/
│       ├── lib/                # Typed API client, EN/FR i18n dictionary, light/dark theme provider
│       ├── components/         # Layout shell (Sidebar, Header), theme-aware Plotly wrapper, UI primitives
│       └── pages/              # Overview, Data & Explorer, Quality, Prepare, Visualize (34), Dashboard, Insights, ML, Settings
├── sample_data/                # Ready-to-test datasets (sales.csv, sensors.csv, students.csv)
├── tests/                      # Pytest unit, generality, i18n, and FastAPI integration test suite
├── dev.py                      # Unified dev (Vite + FastAPI) and single-port production launcher
└── run.sh                      # Quick startup script
```

---

## Key Capabilities

1. **Universal Ingestion & Explorer (`DataPage`)**: Auto-detects delimiters/encodings, switches Excel sheets or SQLite tables, executes read-only `SELECT` SQL queries, exports cleaned/active data to `CSV`/`JSON`/`XLSX`/`Parquet`/`SQLite`, and provides paginated search/sort preview, Column Profiles, Column Inspector distributions, Pearson Correlation heatmap, and Semantic Schema overrides.
2. **Data Quality (`QualityPage`)**: Computes a 0–100 Health Score across completeness, uniqueness, validity, and consistency with 1-click cleaning suggestions.
3. **Prepare & Recipe (`PreparePage`)**: 13 transformations with reorderable/toggleable timeline, undo, Recipe JSON export/import, and Original vs Cleaned toggle.
4. **Visualization Studio (`VisualizePage`)**: Searchable builder covering **34 chart types**, Chart Guide & Importance encyclopedia, Smart Recommender (1–3 columns), Underlying Data Table + CSV export, and EN/FR Natural Language Querying (`NLQ`).
5. **Executive Dashboard (`DashboardPage`)**: Global chip & rule cross-filters, KPI cards, chart move/duplicate/rename/unpin, `.pybi.json` save/load, and standalone HTML report export.
6. **Auto Insights & Machine Learning (`InsightsPage`, `MLPage`)**: Automated statistical discovery, 12 supervised algorithms (`regression` & `classification`), side-by-side 6-model comparison, K-Means + 2D PCA segmentation, chronological split, What-If simulator, and batch CSV scoring.
7. **Light/Dark & Bilingual UI**: one consistent "honest analyst" identity (paper, ink and teal; Inter + IBM Plex Mono) in light or dark mode, a colour-blind-checked chart palette, and a full **EN/FR** toggle. Pages have their own URLs (`#/visualize`), and the layout works on phones.

---

## Quick Start

### 0. Requirements & install (once)

You need **Python 3.10+** and **Node.js 18+** (with `npm`).

```bash
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

The frontend packages (`npm install`) are installed automatically on the first run; you can also run `cd frontend && npm install` yourself.

### 1. Run via script (installs frontend packages if missing, then starts the app)

```bash
./run.sh
```

Or directly via Python:

```bash
python3 dev.py --prod
```

For hot-reload development (`FastAPI` on `:8000`, `Vite` on `:3000`):

```bash
python3 dev.py
```

### 2. Run Verification Tests & Frontend Build

```bash
cd frontend && npx tsc --noEmit && npm run build
cd ..
python3 -m pytest -q
```
