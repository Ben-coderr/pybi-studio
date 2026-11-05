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
- [ ] Day 3 — quality report & health score
- [ ] Day 4–5 — preparation recipes
- [ ] Day 6–7 — charts & chart recommender
- [ ] Day 8–9 — dashboard, filters, KPIs, export
- [ ] Day 10–11 — machine learning
- [ ] Day 12 — auto-insights
- [ ] Day 13 — natural-language queries (optional)
- [ ] Day 14–18 — tests, polish, reports, demo
