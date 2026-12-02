<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.svg">
  <img src="docs/assets/logo-light.svg" alt="PyBI Studio — data you can trust" width="620">
</picture>

### See what your data says, and when not to trust it.

A no-code workbench for business intelligence and machine learning. Load a table, audit its quality,<br>
clean it with a replayable recipe, chart it, build a dashboard and train models, without writing code.

![Python](https://img.shields.io/badge/Python-3.10+-1C2430?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-API-0F766E?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React_18-TypeScript-1C2430?logo=react&logoColor=white)
![Plotly](https://img.shields.io/badge/Plotly-34_charts-0F766E?logo=plotly&logoColor=white)
![Tests](https://img.shields.io/badge/tests-140_passing-0F766E)
![Languages](https://img.shields.io/badge/UI-EN_%7C_FR-B45309)

[Features](#-features) · [How it works](#-how-it-works) · [Quick start](#-quick-start) · [Architecture](#-architecture) · [Docs](#-documentation)

<br>

<img src="docs/assets/screenshots/home.png" alt="PyBI Studio Overview: a trust briefing for the loaded dataset" width="900">

</div>

---

## Why PyBI Studio

Most BI tools happily chart or model whatever you give them. PyBI Studio is built for people who are **not** data scientists, so its main job is to say plainly when a result should *not* be trusted.

| | Promise | What it means in practice |
|---|---|---|
| 🔍 | **Audit before you chart** | Every dataset gets a 0–100 health score (completeness, uniqueness, validity, consistency) and concrete, reversible fixes. |
| 📈 | **Outliers that respect skew** | Prices and revenues are naturally long-tailed. On skewed positive columns the outlier rule also checks on a log scale, so a normal long tail is not reported as an error. |
| ⚖️ | **Models with a verdict** | Every model is compared with a "just guess the average / most common answer" baseline and gets a verdict: *useful*, *weak* or *not useful — don't rely on it*. |

<p align="center">
  <img src="docs/assets/screenshots/ml.png" alt="A model that scores R² −0.02 gets the verdict 'Not useful — don't rely on it'" width="900">
  <br><sub>A random forest that is no better than guessing the average is labelled <b>not useful</b>, not dressed up with a metric.</sub>
</p>

---

## ✨ Features

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/screenshots/quality.png" alt="Data Quality page">
      <h4>Data quality & health score</h4>
      A 0–100 score with its four sub-scores, a missing-values chart and one-click fixes that go into the recipe instead of silently changing the data.
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/screenshots/visualize.png" alt="Visualization Studio">
      <h4>34 chart types, explained</h4>
      A searchable chart builder with a guide for every chart, a recommender that suggests charts from 1–3 columns, and questions in plain English or French (<i>"revenue by region per month"</i>).
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/screenshots/dashboard.png" alt="Dashboard and KPIs">
      <h4>Dashboards & reports</h4>
      KPI cards, cross-filters, reorderable chart tiles, <code>.pybi.json</code> save/load and a self-contained HTML report that opens without Python.
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/screenshots/insights.png" alt="Auto Insights">
      <h4>Automatic insights</h4>
      A scan for correlations, trends, Pareto concentration, group gaps, outliers and skew, each ranked and shown with its chart.
    </td>
  </tr>
</table>

**Also included**

- **Load anything tabular:** CSV, TSV, Excel (any sheet), SQLite (any table, plus read-only `SELECT` queries), JSON and Parquet. Separators and encodings are detected automatically.
- **Semantic types:** columns are profiled as *number, category, date, identifier…*, so an `order_id` is never summed or charted.
- **Replayable recipe:** 13 transformations on a timeline you can reorder, disable, undo and export as JSON to replay on next month's file. Compare against the original at any time.
- **Machine learning:** 12 supervised models (regression and classification), a 6-model comparison, K-Means clustering with a 2D PCA view, chronological splits for time data, a what-if simulator and batch CSV scoring.
- **Bilingual and accessible:** full English/French interface, light and dark mode, a colour-blind-checked chart palette, and a layout that works on phones.

<details>
<summary><b>Dark mode</b></summary>
<br>
<img src="docs/assets/screenshots/dashboard-dark.png" alt="Dashboard in dark mode" width="900">
</details>

---

## 🧭 How it works

Each step is a page in the sidebar. The Overview ticks steps off as you complete them and highlights the next one.

```mermaid
flowchart LR
    A[📂 Load & explore] --> B[🛡️ Check quality]
    B --> C[🔧 Clean with a recipe]
    C --> D[📊 Chart it]
    D --> E[🗂️ Build a dashboard]
    C --> F[✨ Find patterns]
    C --> G[🤖 Predict, honestly]
    E --> H[📄 HTML report]
    G --> V{Verdict}
    V -->|useful| OK[Use with confidence]
    V -->|weak / not useful| NO[Don't rely on it]

    classDef trust fill:#0F766E,color:#fff,stroke:#0F766E
    classDef warn fill:#B45309,color:#fff,stroke:#B45309
    class OK trust
    class NO warn
```

### Tested on four domains

The same pipeline runs unchanged on every sample dataset. Two of the four models are correctly judged **not useful**, which is the point:

| Domain | Dataset | Rows × cols | Health | Target | Model vs baseline | Verdict |
|---|---|---|---|---|---|---|
| Business | `sales.csv` | 2,015 × 11 | 99 | revenue | R² 0.973 vs 0.000 | useful |
| Education | `students.csv` | 1,000 × 12 | 99 | final_score | R² 0.791 vs 0.000 | useful |
| Engineering | `sensors.csv` | 5,760 × 8 | 100 | failure | macro-F1 0.576 vs 0.489 | **not useful** |
| Healthcare | `patients.csv` *(generated in tests)* | 300 × 9 | 100 | recovery_status | macro-F1 0.278 vs 0.278 | **not useful** |

How to read these numbers (for example, why 0.973 on sales is *not* a modelling achievement) is explained in the [technical report §5](docs/technical_report.md#5-evidence-of-generality).

---

## 🚀 Quick start

**Requirements:** Python 3.10+ and Node.js 18+ (with `npm`).

```bash
git clone https://github.com/Ben-coderr/pybi-studio.git
cd pybi-studio

python3 -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -r requirements.txt

./run.sh                             # first run also installs the frontend packages
```

Then open the URL printed in the terminal and click **Load sample** on one of the three datasets.

| Command | What it does |
|---|---|
| `./run.sh` or `python3 dev.py` | Development mode: API on `:8000`, interface with hot reload on `:3000` |
| `python3 dev.py --prod` | Single port: builds the interface if needed and serves everything on `http://127.0.0.1:8000` |
| `python3 -m pytest -q` | Runs the 140 tests |
| `cd frontend && npx tsc --noEmit && npm run build` | Type-checks and builds the interface |

> [!NOTE]
> The server listens on `127.0.0.1` only. It has no login, so it is meant to run on your own machine.

### Sample datasets

| Dataset | Rows | What's inside | Good for |
|---|---|---|---|
| `sales.csv` | 2,015 | Orders with dates, regions, channels, categories, prices, discounts, revenue and satisfaction | BI, dashboards, time trends |
| `sensors.csv` | 5,760 | Machine telemetry: temperature, vibration, pressure, rpm, power and a failure flag | Time series, rare-event classification |
| `students.csv` | 1,000 | Study hours, attendance, sleep, previous score, final score and pass/fail | Regression and classification |

They are generated by [`scripts/generate_samples.py`](scripts/generate_samples.py), with deliberate quality problems (missing values, duplicates, outliers, inconsistent labels) for the quality tools to find.

---

## 🧱 Architecture

All the analysis is plain Python in `core/`, with no web or UI code, so every result can be unit-tested and explained line by line. The API is a thin layer over it, and the React interface only displays what the API computes.

```mermaid
flowchart LR
    UI["🖥️ <b>Browser</b><br>React + TypeScript<br>9 pages · EN/FR · light/dark"]
    API["⚡ <b>FastAPI</b> · backend/<br>8 routers<br>session state: raw → typed → cleaned"]
    subgraph Core["🐍 core/ — pure Python, unit-tested"]
        direction TB
        L["loader · profiler"] --> Q["quality · transforms · recipe"]
        Q --> C["charts · recommender · nlq"]
        Q --> M["ml · insights"]
        C --> D["dashboard · kpis · filters · report"]
    end
    UI -- "JSON requests" --> API
    API --> Core
    API -- "data + Plotly figure JSON" --> UI
```

<details>
<summary><b>Repository layout</b></summary>

```text
pybi-studio/
├── core/                 # Analysis engine (pure Python)
│   ├── loader.py         #   CSV/TSV/Excel/SQLite/JSON/Parquet loading, read-only SQL, exports
│   ├── profiler.py       #   semantic types, column profiles, correlation matrix
│   ├── quality.py        #   0–100 health score, skew-aware outliers, fix suggestions
│   ├── transforms.py     #   13 transformations
│   ├── recipe.py         #   replayable, JSON-serialisable cleaning pipeline
│   ├── chart_catalog.py  #   34 chart definitions with guides
│   ├── charts.py         #   Plotly figure builder, colour-blind-checked palette
│   ├── recommender.py    #   chart suggestions from 1–3 columns
│   ├── nlq.py            #   EN/FR natural-language questions → chart spec
│   ├── filters.py · kpis.py · dashboard.py · report.py
│   ├── insights.py       #   automatic pattern scan
│   └── ml.py             #   12 models, baselines, verdicts, clustering, what-if
├── backend/              # FastAPI app, session state, request schemas, routers/
├── frontend/src/         # React pages, components, typed API client, i18n, theme
├── sample_data/          # sales.csv · sensors.csv · students.csv
├── scripts/              # sample data generator
├── tests/                # 140 pytest tests (unit, API, generality, i18n parity)
├── docs/                 # reports, demo guide, prompts log, README assets
├── dev.py                # launcher (dev / --prod)
└── run.sh
```

</details>

### Optional: natural-language questions with an LLM

By default, questions such as *"average revenue by region"* or *"chiffre d'affaires par mois"* are parsed offline by a rule-based EN/FR parser, and nothing leaves your machine. If an `ANTHROPIC_API_KEY` or `GEMINI_API_KEY` environment variable is set, the question is sent to that LLM instead, together with **only the column names and types**, never the data.

---

## 📚 Documentation

| Document | Contents |
|---|---|
| [Technical report](docs/technical_report.md) | Design choices, architecture, every module, evidence of generality, verification, known limitations |
| [AI-use report](docs/ai_use_report.md) | How AI assistants were used, what was kept, changed or rejected |
| [Prompts log](docs/prompts_log.md) | The actual prompts, verbatim, with outcomes and problems found |
| [Demo rehearsal](docs/demo_rehearsal.md) | Five-minute demo script and likely live-modification requests |

### Known limitations

- Single user: one in-memory session per server, so browser tabs share the same dataset.
- No authentication, which is why the server binds to localhost only.
- Some backend-generated text (insight descriptions, error messages) is English only.

---

<div align="center">
<sub>Built as an ING4 <b>Data Visualization</b> course project · Python · FastAPI · React · Plotly · scikit-learn</sub>
</div>
