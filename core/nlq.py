"""Natural language to ChartSpec translator (bilingual EN/FR).

Privacy-first: sends ONLY column names and semantic types when an LLM key is
configured; falls back gracefully to a fast deterministic rule parser offline.
"""
from __future__ import annotations

import json
import os
import re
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


def _offline_rule_parser(query: str, df: pd.DataFrame) -> ChartSpec | None:
    """Heuristic parser for common EN/FR analytical chart queries."""
    q = query.lower().strip()
    cols_lower = {c.lower(): c for c in df.columns}
    # Match column names (longest names first to prevent partial shadowing)
    sorted_cols = sorted(cols_lower.items(), key=lambda kv: len(kv[0]), reverse=True)
    mentioned = [real for low, real in sorted_cols if low in q]
    if not mentioned:
        # Also allow underscore-to-space matching (e.g. "unit price" -> "unit_price")
        mentioned = [real for low, real in sorted_cols if low.replace("_", " ") in q]
    if not mentioned:
        return None

    agg = (
        "mean"
        if any(w in q for w in ("average", "avg", "mean", "moyenne"))
        else "sum"
        if any(w in q for w in ("total", "sum", "somme"))
        else "count"
        if any(w in q for w in ("count", "number of", "nombre"))
        else "max"
        if any(w in q for w in ("max", "highest", "peak"))
        else "min"
        if any(w in q for w in ("min", "lowest"))
        else None
    )

    top_match = re.search(r"\btop\s+(\d+)\b", q)
    top_n = int(top_match.group(1)) if top_match else None

    # Explicit chart type hints
    explicit_type: str | None = None
    if any(w in q for w in ("pareto", "80/20")):
        explicit_type = "pareto"
    elif "waterfall" in q:
        explicit_type = "waterfall"
    elif "funnel" in q:
        explicit_type = "funnel"
    elif any(w in q for w in ("pie", "camembert")):
        explicit_type = "pie"
    elif "donut" in q or "doughnut" in q:
        explicit_type = "donut"
    elif any(w in q for w in ("box", "outlier", "quartile")):
        explicit_type = "box"
    elif any(w in q for w in ("scatter", "correlation", "vs", "versus", "contre")):
        explicit_type = "scatter"

    if any(w in q for w in ("distribution", "histogram", "spread", "répartition")):
        num_m = [c for c in mentioned if pd.api.types.is_numeric_dtype(df[c])]
        if num_m:
            return ChartSpec(chart_type=explicit_type or "histogram", x=num_m[0], title=f"Distribution of {num_m[0]}")

    if any(w in q for w in ("trend", "over time", "evolution", "tendance", "évolution")):
        date_cols = [c for c in df.columns if pd.api.types.is_datetime64_any_dtype(df[c])]
        num_m = [c for c in mentioned if pd.api.types.is_numeric_dtype(df[c])]
        if date_cols and num_m:
            return ChartSpec(
                chart_type="line",
                x=date_cols[0],
                y=num_m[0],
                aggregation=agg or "mean",
                sort_by="x_asc",
                title=f"Trend of {num_m[0]} over {date_cols[0]}",
            )

    if " by " in q or " par " in q:
        parts = re.split(r"\s+(?:by|par)\s+", q, maxsplit=1)
        if len(parts) == 2:
            left_part, right_part = parts
            y_col = next((real for low, real in sorted_cols if low in left_part or low.replace("_", " ") in left_part), None)
            x_col = next((real for low, real in sorted_cols if low in right_part or low.replace("_", " ") in right_part), None)
            if x_col and y_col:
                return ChartSpec(
                    chart_type=explicit_type or "bar",
                    x=x_col,
                    y=y_col,
                    aggregation=agg or "sum",
                    top_n=top_n or 12,
                    sort_by="y_desc",
                    title=f"{y_col} by {x_col}",
                )

    if len(mentioned) >= 2:
        c1, c2 = mentioned[:2]
        is_num1 = pd.api.types.is_numeric_dtype(df[c1])
        is_num2 = pd.api.types.is_numeric_dtype(df[c2])
        if is_num1 and is_num2:
            return ChartSpec(chart_type=explicit_type or "scatter", x=c1, y=c2, title=f"{c2} vs {c1}")
        if is_num1 and not is_num2:
            return ChartSpec(chart_type=explicit_type or "bar", x=c2, y=c1, aggregation=agg or "sum", top_n=top_n or 12, title=f"{c1} by {c2}")
        if not is_num1 and is_num2:
            return ChartSpec(chart_type=explicit_type or "bar", x=c1, y=c2, aggregation=agg or "sum", top_n=top_n or 12, title=f"{c2} by {c1}")

    c = mentioned[0]
    if pd.api.types.is_numeric_dtype(df[c]):
        return ChartSpec(chart_type=explicit_type or "histogram", x=c, title=f"Distribution of {c}")
    return ChartSpec(chart_type=explicit_type or "bar", x=c, aggregation="count", top_n=top_n or 12, title=f"Count of {c}")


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
                "Try phrasing like 'average revenue by region' or 'distribution of age'."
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
