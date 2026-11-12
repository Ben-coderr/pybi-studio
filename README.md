# PyBI Studio

A modern Business-Intelligence studio for **non-programmers**: load any tabular dataset, check its quality, clean it with a replayable recipe, build interactive charts and dashboards, discover automatic insights, and train an understandable machine-learning model — in English or French.

> ING4 — Data Visualization — Open-Ended Practical Project.

---

## Quick Start (Web Application — React & FastAPI)

PyBI Studio 2.0 features a modern web architecture with a **FastAPI** backend and a **React 18 + Vite + TypeScript + Tailwind CSS + shadcn/ui** frontend with Geist typography, Zinc design system, and zero emojis.

### 1. Requirements & Setup
Requires **Python 3.10+** and **Node.js 18+**.

```bash
# 1. Activate Python virtual environment & install requirements
source ~/.venvs/pybi-studio/bin/activate
pip install -r requirements.txt
pip install fastapi uvicorn httpx

# 2. Install frontend dependencies (already pre-built)
cd frontend && npm install && cd ..
```

### 2. Run Application
Launch both backend and frontend with a single command:

```bash
./run.sh
# or: python dev.py
```

- **Frontend UI:** [http://localhost:3000](http://localhost:3000)
- **Backend API Docs:** [http://localhost:8000/docs](http://localhost:8000/docs)

*(Note: The legacy Streamlit UI remains accessible via `streamlit run app.py` on port 8501).*

---

## Running the Automated Test Suite

The project includes an exhaustive test suite covering all pure-Python computation engines and the REST API:

```bash
pytest
```
*Current status: **118 passed in 123s** (100% green).*

---

## Architecture

```
frontend/              React 18 + Vite + TypeScript + Tailwind CSS + shadcn/ui
  src/
    components/ui/     shadcn/ui primitives (Button, Card, Badge, Tabs, Table, etc.)
    components/        Sidebar (fixed navigation), Header, PlotlyChart wrapper
    pages/             8 workflow views (Home, Data, Quality, Prepare, Visualize, Dashboard, Insights, ML)
    lib/               api.ts (REST client), i18n.ts (EN/FR dictionary), utils.ts
backend/               FastAPI REST backend
  app.py               API routes for all 8 workflows + CORS + Plotly serialization
  state.py             In-memory session state manager
core/                  Pure-Python engines (zero UI dependencies)
  loader.py            Multi-format ingestion (CSV, XLSX, Parquet, JSON) & encoding detection
  profiler.py          Statistical profiling & semantic type inference
  quality.py           Health scoring (completeness, uniqueness, validity, consistency)
  recipe.py            Auditable recipe model with replay, undo, and validation
  transforms.py        15 atomic transformation primitives
  charts.py            Plotly chart builders (10 chart types)
  recommender.py       Heuristic chart recommendation engine
  filters.py           Dynamic cross-filtering engine
  kpis.py              Key Performance Indicator aggregations
  dashboard.py         Dashboard serialization spec
  report.py            Self-contained standalone HTML report generator
  ml.py                Explainable ML (task detection, baseline comparisons, permutation importance)
  insights.py          Algorithmic insight discovery (trends, outliers, distributions)
  nlq.py               Natural language query parser (grammar rules + Gemini fallback)
sample_data/           Curated multi-domain datasets (sales.csv, students.csv, sensors.csv)
tests/                 118 unit and integration tests (test_api.py, test_generality.py, etc.)
docs/                  Academic reports (technical report, AI-use report, defense guide)
```

## Sample datasets

| File | Domain | Rows | Built-in quality issues |
|---|---|---|---|
| `sales.csv` | Business | ~2 000 | missing satisfaction/region, bulk-order outliers, duplicated rows |
| `students.csv` | Education | 1 000 | missing values, `yes`/`Yes` label inconsistency, impossible ages |
| `sensors.csv` | Engineering | ~5 800 | missing readings, faulty temperature spikes |

## Progress

- [x] Day 1 — scaffold, FR/EN i18n, session state, navigation, sample datasets, tests
- [x] Day 2 — data loading (CSV/Excel/JSON/Parquet, auto-detection), semantic type profiling, Data page
- [x] Day 3 — quality report & health score
- [x] Day 4–5 — preparation recipes
- [x] Day 6–7 — charts & chart recommender
- [x] Day 8–9 — dashboard, filters, KPIs, export
- [x] Day 10–11 — machine learning
- [x] Day 12 — auto-insights
- [x] Day 13 — natural-language queries (optional)
- [x] Day 14 — comprehensive tests & multi-domain generality verification (108 tests passing)
- [x] Day 15–16 — UI polish, light CSS theme, 100% i18n FR/EN key parity
- [x] Day 17–18 — technical report, AI-use report, prompts log, oral defense rehearsal guide

## Deliverables & Documentation

- **Technical Report:** [`docs/technical_report.md`](docs/technical_report.md) — Architecture, problem statement, core functions, and multi-domain generality proof.
- **AI-Use Report:** [`docs/ai_use_report.md`](docs/ai_use_report.md) — Academic AI usage synthesis, critical evaluations (kept/changed/rejected), and bug diagnostics.
- **AI Prompts Log:** [`docs/prompts_log.md`](docs/prompts_log.md) — Verbatim prompts, LLM responses, and chronologically recorded interaction entries.
- **Oral Defense & Demo Rehearsal Guide:** [`docs/demo_rehearsal.md`](docs/demo_rehearsal.md) — 5-minute live demonstration script, oral defense Q&A notes, and live modification cheat-sheets.
- **Master Plan:** [`PyBI_Studio_Plan.md`](PyBI_Studio_Plan.md) — 18-day architectural plan and feature specifications.
