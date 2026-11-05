# AI-Use Log (raw material for the AI-use report)

Fill one entry per significant AI interaction. The brief asks for: the actual prompts, the LLM used, the generated outputs, what was kept or changed, problems encountered, and how results were verified.

**LLM used:** Claude Opus 5.5 (`claude-opus-5-5`) through Claude Code (CLI agent).

---

## Entry 1 — 2026-11-05 — Project planning

**Prompt (verbatim):**
> there is in image in the folder its a picture of a document that has details about project i want you to read everything and start planning the ultimate plan to create the best version of the project

**Clarifications the AI asked / my answers:** framework → Streamlit · solo, ~2–3 weeks · standout features → smart chart recommender, NL queries (LLM), recipe/step replay, auto-insights · UI language → FR/EN toggle.

**Output:** `PyBI_Studio_Plan.md` — tech stack, architecture (`core/` logic separated from UI, everything stored as JSON "specs"), 7-page feature spec, 18-day schedule with cut-order, demo-prep list, verification checklist.

**Kept / changed:** _(fill in: what you agreed with, what you changed and why)_

**Verification:** _(fill in: e.g. re-read the brief and checked every requirement maps to a page)_

---

## Entry 2 — 2026-11-05 — Day 1 scaffold

**Prompt (verbatim):**
> don't forget to connect with git and make sure everythiing is connected with git + start day 1

**Output:** git repo + GitHub remote; `app.py` with `st.navigation`; `i18n/` (en/fr JSON + `t()` helper); `ui/state.py` (session-state defaults); placeholder pages in `views/`; `scripts/generate_samples.py` (3 synthetic datasets with deliberate quality issues); tests for i18n and samples.

**AI design decisions to be able to explain:**
- Pages are in `views/` and registered with `st.navigation` (instead of the `pages/` folder) so page titles can be translated at runtime.
- `translate()` is pure Python (testable); `t()` only adds "read the language from session_state".
- Missing translation → falls back to English → falls back to the key itself (visible, never crashes).
- Virtualenv created outside Google Drive to avoid syncing thousands of package files.

**Kept / changed:** _(fill in)_

**Problems encountered:**
- The first generated `students.csv` had 130 missing `parental_education` values instead of the ~40 injected on purpose. Cause: the category was the string `"None"`, which `pandas.read_csv` treats as a missing value by default. Fix: renamed the category to `"No diploma"`. Lesson for the Data page: the loader must be careful with default NA strings.
- Sensor failure rate was only 1.8% — too rare for a meaningful classification demo. Adjusted the risk formula → 4.4%.

**Verification:** inspected missing counts / duplicates / min-max of every sample after generation; `pytest` → 7 passed; Streamlit `AppTest` rendered all 8 pages in EN and FR with 0 exceptions and translated titles.

---

<!-- Template
## Entry N — YYYY-MM-DD — Topic
**Prompt (verbatim):**
**Output (summary / files):**
**Kept / changed / rejected — and why:**
**Problems encountered (bugs, hallucinations):**
**Verification (tests, manual check):**
-->
