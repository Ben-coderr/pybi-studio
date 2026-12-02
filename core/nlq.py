"""Natural language to ChartSpec translator (bilingual EN/FR).

Privacy-first: sends ONLY column names and semantic types when an LLM key is
configured; falls back gracefully to a fast deterministic rule parser offline.
"""
from __future__ import annotations

import difflib
import json
import os
import re
import unicodedata
from dataclasses import dataclass

import pandas as pd

from core.charts import AGGREGATIONS, CHART_TYPES, ChartSpec
from core.profiler import ColumnProfile


@dataclass
class NLQResult:
    success: bool
    spec: ChartSpec | None = None
    explanation: str = ""
    error: str | None = None
    provider: str = "offline"


def _norm(text: str) -> str:
    """Lowercase and strip accents so 'Région' == 'region'."""
    text = unicodedata.normalize("NFKD", str(text).lower())
    return "".join(ch for ch in text if not unicodedata.combining(ch))


def _words(text: str) -> list[str]:
    return re.findall(r"[a-z0-9%]+", _norm(text))


# French words mapped to the English words commonly used in column names.
_FR_EN = {
    "vente": ["sales", "sale", "revenue"], "ventes": ["sales", "sale", "revenue"], "chiffre": ["revenue", "sales"],
    "revenu": ["revenue", "income"], "revenus": ["revenue", "income"], "benefice": ["profit"], "marge": ["margin"],
    "canal": ["channel"], "canaux": ["channel"], "categorie": ["category"], "categories": ["category"],
    "produit": ["product"], "produits": ["product"], "client": ["customer", "client"], "clients": ["customer", "client"],
    "commande": ["order"], "commandes": ["order"], "prix": ["price"], "unitaire": ["unit"], "quantite": ["quantity", "qty"],
    "remise": ["discount"], "note": ["score", "grade"], "notes": ["score", "grade"], "finale": ["final"], "final": ["final"],
    "precedente": ["previous"], "ecole": ["school"], "eleve": ["student"], "eleves": ["student"], "etudiant": ["student"],
    "heures": ["hours"], "heure": ["hours", "hour"], "etude": ["study"], "sommeil": ["sleep"], "presence": ["attendance"],
    "assiduite": ["attendance"], "genre": ["gender"], "sexe": ["gender"], "reussite": ["passed", "pass"], "machine": ["machine"],
    "vibration": ["vibration"], "pression": ["pressure"], "puissance": ["power"], "panne": ["failure"], "pannes": ["failure"],
    "defaillance": ["failure"], "vitesse": ["rpm", "speed"], "date": ["date"], "jour": ["day", "date"], "pays": ["country"],
    "ville": ["city"], "magasin": ["store"], "employe": ["employee"], "salaire": ["salary"], "duree": ["duration"],
}


def _word_matches(token: str, word: str) -> bool:
    """Exact, plural/prefix ('regions', 'revenu' ~ 'revenue') or close spelling."""
    if token == word:
        return True
    if min(len(token), len(word)) >= 5 and (token.startswith(word) or word.startswith(token)):
        return True
    return len(token) >= 6 and difflib.SequenceMatcher(None, token, word).ratio() >= 0.85


def _find_columns(words: list[str], df: pd.DataFrame) -> list[tuple[int, str]]:
    """Columns mentioned in `words`, as (position of first matched word, column).

    A column matches when every word of its name appears in the query
    (so 'unit price' matches unit_price but 'price' alone does not grab it
    when another column fits better). Matching is word-based, so short
    column names no longer match inside unrelated words.
    """
    variants = [[w, *_FR_EN.get(w, [])] for w in words]

    def where(token: str) -> int | None:
        return next((i for i, vs in enumerate(variants) if any(_word_matches(token, v) for v in vs)), None)

    col_tokens = {
        col: [t for t in re.split(r"[^a-z0-9%]+", _norm(col)) if len(t) >= 2 and not t.isdigit()]
        for col in df.columns
    }
    found: list[tuple[int, int, str]] = []
    for col, tokens in col_tokens.items():
        if not tokens:
            continue
        positions = [where(t) for t in tokens]
        if all(p is not None for p in positions):
            found.append((min(positions), -len(tokens), col))
    # Partial names: 'category' -> product_category when no other column contains that word.
    full = {c for _, _, c in found}
    token_owners: dict[str, list[str]] = {}
    for col, tokens in col_tokens.items():
        for t in set(tokens):
            if len(t) >= 4 and t not in ("week", "rate", "total", "date"):
                token_owners.setdefault(t, []).append(col)
    for t, owners in token_owners.items():
        if len(owners) == 1 and owners[0] not in full:
            pos = where(t)
            if pos is not None:
                found.append((pos, 0, owners[0]))
    # Prefer longer column names when two columns claim the same word.
    found.sort(key=lambda f: (f[0], f[1]))
    taken: set[int] = set()
    result: list[tuple[int, str]] = []
    for pos, neg_len, col in found:
        if pos in taken:
            continue
        taken.add(pos)
        result.append((pos, col))
    return result


_AGG_WORDS = {
    "mean": {"average", "avg", "mean", "moyen", "moyenne", "moyens", "moyennes"},
    "sum": {"total", "sum", "somme", "totale", "totaux", "cumul"},
    "count": {"count", "number", "nombre", "combien", "how", "nb"},
    "median": {"median", "mediane"},
    "max": {"max", "maximum", "highest", "peak", "plus", "maximal"},
    "min": {"min", "minimum", "lowest", "minimal"},
}
_GRAIN_WORDS = {
    "D": {"day", "days", "daily", "jour", "jours", "quotidien", "date"},
    "W": {"week", "weeks", "weekly", "semaine", "semaines", "hebdomadaire"},
    "M": {"month", "months", "monthly", "mois", "mensuel", "mensuelle"},
    "Q": {"quarter", "quarters", "quarterly", "trimestre", "trimestres", "trimestriel"},
    "Y": {"year", "years", "yearly", "annual", "annee", "annees", "an", "ans", "annuel"},
}
_TYPE_WORDS = [
    ("pareto", {"pareto", "80/20"}),
    ("waterfall", {"waterfall", "cascade"}),
    ("funnel", {"funnel", "entonnoir"}),
    ("pie", {"pie", "camembert"}),
    ("donut", {"donut", "doughnut", "anneau"}),
    ("box", {"box", "boxplot", "outlier", "outliers", "quartile", "quartiles", "boite", "aberrantes"}),
    ("scatter", {"scatter", "correlation", "vs", "versus", "contre", "nuage"}),
    ("line", {"line", "ligne", "courbe"}),
    ("treemap", {"treemap"}),
    ("histogram", {"histogram", "histogramme"}),
]
_SPLIT_WORDS = {"by", "per", "par", "selon", "across", "each", "chaque", "pour"}
_TREND_WORDS = {"trend", "trends", "evolution", "tendance", "over", "time", "temps", "timeline"}
_DIST_WORDS = {"distribution", "histogram", "spread", "repartition", "histogramme"}


def _default_agg(col: str) -> str:
    """Sum additive measures (revenue, quantity); average everything else."""
    from core.recommender import _ADDITIVE_HINTS, _MONEY_HINTS

    return "sum" if (_MONEY_HINTS.search(col) or _ADDITIVE_HINTS.search(col)) else "mean"


def _offline_rule_parser(query: str, df: pd.DataFrame) -> ChartSpec | None:
    """Deterministic EN/FR parser for common analytical questions.

    Examples: 'average revenue by region', 'revenu moyen par région',
    'total revenue by month', 'nombre de commandes par canal',
    'distribution of age', 'revenue vs quantity', 'top 5 products by sales'.
    """
    words = _words(query)
    if not words:
        return None
    wordset = set(words)

    def is_num(c: str) -> bool:
        return pd.api.types.is_numeric_dtype(df[c]) and not pd.api.types.is_bool_dtype(df[c])

    def is_date(c: str) -> bool:
        return pd.api.types.is_datetime64_any_dtype(df[c])

    mentioned = _find_columns(words, df)
    date_cols = [c for c in df.columns if is_date(c)]

    agg = next((a for a, ws in _AGG_WORDS.items() if wordset & ws), None)
    if agg == "max" and "plus" in wordset and not ({"haut", "grand", "eleve"} & wordset):
        agg = None  # 'plus' alone is just 'more'
    if agg == "count" and "how" in wordset and "many" not in wordset:
        agg = None
    grain = next((g for g, ws in _GRAIN_WORDS.items() if wordset & ws), None)
    explicit_type = next((t for t, ws in _TYPE_WORDS if wordset & ws), None)
    top_match = re.search(r"\b(?:top|les)\s+(\d+)\b", _norm(query))
    top_n = int(top_match.group(1)) if top_match else None

    # Split "<measure> by <dimension>"
    split_at = next((i for i, w in enumerate(words) if w in _SPLIT_WORDS), None)
    left = [c for p, c in mentioned if split_at is None or p < split_at]
    right = [c for p, c in mentioned if split_at is not None and p > split_at]

    measure = next((c for c in left if is_num(c)), None) or next((c for c in right if is_num(c)), None)
    if measure is None:
        # "failures by machine": a yes/no (or 0/1) column before "by" is counted by summing it.
        flag = next((c for c in left if pd.api.types.is_bool_dtype(df[c]) or set(df[c].dropna().unique()) <= {0, 1, True, False}), None)
        if flag is not None and split_at is not None:
            measure, agg = flag, agg or "sum"

    # 1. Time series: "by month", "over time", "évolution", or a date column on the right.
    right_date = next((c for c in right if is_date(c)), None)
    wants_time = grain is not None or bool(wordset & _TREND_WORDS) or right_date is not None
    if wants_time and date_cols and not (wordset & _DIST_WORDS):
        x = right_date or next((c for _, c in mentioned if is_date(c)), None) or date_cols[0]
        a = (agg or _default_agg(measure)) if measure else "count"
        if a == "count":
            measure_label = "Records"
        else:
            measure_label = f"{a.title()} {measure}"
        grain_label = {"D": "day", "W": "week", "M": "month", "Q": "quarter", "Y": "year"}.get(grain or "", "")
        return ChartSpec(
            chart_type=explicit_type if explicit_type in ("line", "area") else ("bar" if explicit_type == "bar" else "line"),
            x=x,
            y=measure if a != "count" else None,
            aggregation=a,
            sort_by="x_asc",
            time_grain=grain,
            title=f"{measure_label} by {grain_label}" if grain_label else f"{measure_label} over time",
        )

    if not mentioned:
        return None

    # 2. Distribution of one numeric column.
    if wordset & _DIST_WORDS or explicit_type == "histogram":
        num_m = [c for _, c in mentioned if is_num(c)]
        if num_m:
            return ChartSpec(chart_type=explicit_type if explicit_type in ("box",) else "histogram",
                             x=num_m[0], title=f"Distribution of {num_m[0]}")

    # 3. "<measure> by <dimension>" (or "nombre de X par Y").
    dimension = next((c for c in right if not is_num(c)), None) or next((c for c in right if c != measure), None)
    if dimension is None:
        # "top 5 products by revenue": the dimension is on the left, the measure after "by".
        dimension = next((c for c in left if not is_num(c)), None)
        if dimension is None and split_at is None:
            dimension = next((c for _, c in mentioned if not is_num(c)), None)
    if dimension:
        a = (agg or _default_agg(measure)) if measure else "count"
        y = measure if a != "count" else None
        chart = explicit_type if explicit_type in ("bar", "pie", "donut", "treemap", "pareto", "funnel", "box", "line") else "bar"
        if chart == "box":
            return ChartSpec(chart_type="box", x=dimension, y=measure, title=f"{measure} by {dimension}")
        label = "Records" if a == "count" else f"{a.title()} {measure}"
        return ChartSpec(chart_type=chart, x=dimension, y=y, aggregation=a, top_n=top_n or 12,
                         sort_by="y_desc", title=f"{label} by {dimension}")

    # 4. Two numeric columns: relationship.
    nums = [c for _, c in mentioned if is_num(c)]
    if len(nums) >= 2:
        y, x = nums[0], nums[1]  # "revenue vs quantity" reads as revenue (Y) against quantity (X)
        return ChartSpec(chart_type="scatter", x=x, y=y, title=f"{y} vs {x}")

    c = mentioned[0][1]
    if is_num(c):
        return ChartSpec(chart_type="box" if explicit_type == "box" else "histogram", x=c, title=f"Distribution of {c}")
    return ChartSpec(chart_type=explicit_type or "bar", x=c, aggregation="count", top_n=top_n or 12,
                     sort_by="y_desc", title=f"Records by {c}")


def _extract_json_block(text: str) -> dict:
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    return json.loads(cleaned)


def query_to_chart(
    query: str,
    df: pd.DataFrame,
    profiles: list[ColumnProfile] | None = None,
) -> NLQResult:
    """Translate a natural language query into a validated ChartSpec."""
    if not query.strip():
        return NLQResult(success=False, error="Query cannot be empty.")

    anthropic_key = os.environ.get("ANTHROPIC_API_KEY")
    gemini_key = os.environ.get("GEMINI_API_KEY")

    if not anthropic_key and not gemini_key:
        spec = _offline_rule_parser(query, df)
        if spec:
            return NLQResult(
                success=True,
                spec=spec,
                explanation=f"Interpreted locally via rule engine: {spec.chart_type} chart ({spec.title}).",
                provider="offline_heuristic",
            )
        return NLQResult(
            success=False,
            error=(
                "No LLM API key detected and local parser could not match columns in your query. "
                "Try phrasing like 'average revenue by region', 'revenu total par mois' or 'distribution of age'."
            ),
            provider="offline",
        )

    prof_map = {p.name: p for p in (profiles or [])}
    schema_info = []
    for col in df.columns:
        p = prof_map.get(col)
        t_name = p.sem_type.value if p else ("numeric" if pd.api.types.is_numeric_dtype(df[col]) else "categorical")
        schema_info.append(f"- {col} ({t_name})")

    prompt = f"""Translate the user query into one ChartSpec JSON object using ONLY columns from the schema below.

Schema:
{chr(10).join(schema_info)}

Supported chart_type values: {CHART_TYPES}
Supported aggregation values: {AGGREGATIONS}

Output valid JSON only:
{{
  "chart_type": "<chart_type>",
  "title": "<short title>",
  "x": "<column or null>",
  "y": "<column or null>",
  "color": "<column or null>",
  "aggregation": "<agg or null>",
  "top_n": <int or null>
}}

Query: "{query}"
JSON:"""

    if gemini_key:
        try:
            import urllib.request

            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={gemini_key}"
            body_bytes = json.dumps({"contents": [{"parts": [{"text": prompt}]}]}).encode("utf-8")
            req = urllib.request.Request(url, data=body_bytes, headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
                spec = ChartSpec.from_dict(_extract_json_block(raw_text))
                return NLQResult(success=True, spec=spec, explanation=f"Generated via Gemini: {spec.title}", provider="gemini")
        except Exception:
            pass

    if anthropic_key:
        try:
            import urllib.request

            req_data = json.dumps({
                "model": "claude-3-5-sonnet-20241022",
                "max_tokens": 400,
                "messages": [{"role": "user", "content": prompt}],
            }).encode("utf-8")
            req = urllib.request.Request(
                "https://api.anthropic.com/v1/messages",
                data=req_data,
                headers={
                    "x-api-key": anthropic_key,
                    "anthropic-version": "2023-06-01",
                    "content-type": "application/json",
                },
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                body = json.loads(resp.read().decode("utf-8"))
                spec = ChartSpec.from_dict(_extract_json_block(body["content"][0]["text"]))
                return NLQResult(success=True, spec=spec, explanation=f"Generated via Claude: {spec.title}", provider="anthropic")
        except Exception:
            pass

    offline_spec = _offline_rule_parser(query, df)
    if offline_spec:
        return NLQResult(
            success=True,
            spec=offline_spec,
            explanation=f"Fallback to local rule engine: {offline_spec.chart_type} chart.",
            provider="offline_fallback",
        )
    return NLQResult(success=False, error="Could not interpret query. Try naming exact columns.", provider="offline")
