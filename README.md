# 📊 PyBI Studio

A Python Business-Intelligence studio for **non-programmers**: load any tabular dataset, check its quality, clean it with a replayable recipe, build interactive charts and dashboards, discover automatic insights, and train an understandable machine-learning model — in English or French.

> ING4 — Data Visualization — Open-Ended Practical Project. Full plan: [`PyBI_Studio_Plan.md`](PyBI_Studio_Plan.md).

## Quick start

Requires **Python 3.10+**.

```bash
# 1. Create a virtual environment.
#    Tip: if the project sits in a cloud-synced folder (Google Drive, iCloud…),
#    create the venv OUTSIDE it so thousands of package files aren't synced.
python3 -m venv ~/.venvs/pybi-studio
source ~/.venvs/pybi-studio/bin/activate      # Windows: %USERPROFILE%\.venvs\pybi-studio\Scripts\activate

# 2. Install dependencies
pip install -r requirements.txt

# 3. (Optional) regenerate the sample datasets
python scripts/generate_samples.py

# 4. Run the app
streamlit run app.py

# 5. Run the tests
pytest
```

## Project structure

```
app.py                 Entry point: page config, sidebar, navigation
views/                 One file per page (Streamlit UI only)
core/                  Pure-Python logic (no Streamlit) — unit-tested
ui/                    Shared widgets and session-state helpers
i18n/                  en.json / fr.json + t() translation helper
sample_data/           3 datasets from 3 domains (business, education, engineering)
scripts/               Utility scripts (sample data generator)
tests/                 pytest suite
docs/                  Technical report, AI-use report, prompts log
```

**Design rule:** `views/` only displays things; all computation lives in `core/`, so it can be tested and explained independently of the interface.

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
