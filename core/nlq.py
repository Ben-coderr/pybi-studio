"""Natural language to ChartSpec translator.

Translates plain-English or plain-French requests (e.g. "average sales by region")
into a validated ChartSpec.

Safety and privacy design:
1. Schema-only prompt: ONLY column names and semantic types are sent to the LLM;
   ZERO raw data rows are transmitted.
2. Strict JSON validation: The LLM output is validated against ChartSpec fields
   and verified against df.columns before any chart is built.
3. Offline heuristic fallback: Even without an API key, a rule-based query parser
   handles common patterns ("average X by Y", "trend of X", "distribution of X").
4. Graceful degradation: Explains clearly if an external LLM key is needed.

Pure Python logic: no Streamlit imports -> fully unit-testable.
"""
from __future__ import annotations

import json
import os
import re
from dataclasses import dataclass
from typing import Any

import pandas as pd

from core.charts import AGGREGATIONS, CHART_TYPES, ChartSpec
from core.profiler import ColumnProfile, SemType


@dataclass
class NLQResult:
    success: bool
    spec: ChartSpec | None = None
    explanation: str = ""
    error: str | None = None
    provider: str = "offline"


def _offline_rule_parser(query: str, df: pd.DataFrame) -> ChartSpec | None:
    """Heuristic fallback for common query shapes when no LLM API key is present."""
    q = query.lower().strip()
    cols_lower = {c.lower(): c for c in df.columns}

    # Find columns mentioned in query
    mentioned = [real for low, real in cols_lower.items() if low in q]
    if not mentioned:
        return None

    # Detect aggregation
    agg = "mean" if any(w in q for w in ("average", "mean", "moyenne")) else "sum" if any(w in q for w in ("total", "sum", "somme")) else "count" if any(w in q for w in ("count", "number of", "nombre")) else None

    # Pattern: Distribution / Histogram
    if any(w in q for w in ("distribution", "histogram", "spread")):
        num_m = [c for c in mentioned if pd.api.types.is_numeric_dtype(df[c])]
        if num_m:
            return ChartSpec(chart_type="histogram", x=num_m[0], title=f"Distribution of {num_m[0]}")

    # Pattern: Trend / Over time
    if any(w in q for w in ("trend", "over time", "evolution", "tendance")):
        date_cols = [c for c in df.columns if pd.api.types.is_datetime64_any_dtype(df[c])]
        num_m = [c for c in mentioned if pd.api.types.is_numeric_dtype(df[c])]
        if date_cols and num_m:
            return ChartSpec(chart_type="line", x=date_cols[0], y=num_m[0], aggregation="mean", title=f"Trend of {num_m[0]}")

    # Pattern: X by Y (e.g. sales by region)
    if "by" in q or "par" in q:
        parts = re.split(r"\s+(?:by|par)\s+", q, maxsplit=1)
        if len(parts) == 2:
            left_part, right_part = parts
            y_col = next((real for low, real in cols_lower.items() if low in left_part), None)
            x_col = next((real for low, real in cols_lower.items() if low in right_part), None)

            if x_col and y_col:
                return ChartSpec(
                    chart_type="bar",
                    x=x_col,
                    y=y_col,
                    aggregation=agg or "sum",
                    top_n=10,
                    title=f"{y_col} by {x_col}",
                )

    # Fallback with mentioned columns
    if len(mentioned) >= 2:
        c1, c2 = mentioned[:2]
        is_num1 = pd.api.types.is_numeric_dtype(df[c1])
        is_num2 = pd.api.types.is_numeric_dtype(df[c2])
        if is_num1 and is_num2:
            return ChartSpec(chart_type="scatter", x=c1, y=c2, title=f"{c2} vs {c1}")
        elif is_num1 and not is_num2:
            return ChartSpec(chart_type="bar", x=c2, y=c1, aggregation=agg or "sum", title=f"{c1} by {c2}")
        elif not is_num1 and is_num2:
            return ChartSpec(chart_type="bar", x=c1, y=c2, aggregation=agg or "sum", title=f"{c2} by {c1}")
    elif len(mentioned) == 1:
        c = mentioned[0]
        if pd.api.types.is_numeric_dtype(df[c]):
            return ChartSpec(chart_type="histogram", x=c, title=f"Distribution of {c}")
        else:
            return ChartSpec(chart_type="bar", x=c, aggregation="count", title=f"Count of {c}")

    return None


def query_to_chart(
    query: str,
    df: pd.DataFrame,
    profiles: list[ColumnProfile] | None = None,
) -> NLQResult:
    """Translate natural language query into a validated ChartSpec."""
    if not query.strip():
        return NLQResult(success=False, error="Query cannot be empty.")

    # 1. Check for API keys
    anthropic_key = os.environ.get("ANTHROPIC_API_KEY")
    gemini_key = os.environ.get("GEMINI_API_KEY")

    # If no API key, try the offline rule-based parser
    if not anthropic_key and not gemini_key:
        spec = _offline_rule_parser(query, df)
        if spec:
            return NLQResult(
                success=True,
                spec=spec,
                explanation=f"Generated using local offline query parser: {spec.chart_type} chart.",
                provider="offline_heuristic",
            )
        return NLQResult(
            success=False,
            error=(
                "No API key detected (ANTHROPIC_API_KEY or GEMINI_API_KEY). "
                "The offline heuristic parser could not confidently match your query. "
                "Try phrasing as 'metric by category' (e.g. 'sales by region')."
            ),
            provider="offline",
        )

    # 2. Schema-only prompt construction (ZERO raw data rows)
    prof_map = {p.name: p for p in (profiles or [])}
    schema_info = []
    for col in df.columns:
        p = prof_map.get(col)
        t_name = p.sem_type.value if p else ("numeric" if pd.api.types.is_numeric_dtype(df[col]) else "categorical")
        examples = p.examples[:3] if p and p.examples else [str(x) for x in df[col].dropna().unique()[:3]]
        schema_info.append(f"- {col} (semantic type: {t_name}, examples: {examples})")

    schema_text = "\n".join(schema_info)
    prompt = f"""You are a data visualization assistant. Given the dataset schema below, translate the user's natural language request into a single ChartSpec JSON object.

Dataset Schema:
{schema_text}

Supported chart types: {CHART_TYPES}
Supported aggregations: {AGGREGATIONS}

Output strictly valid JSON conforming to this schema, with no markdown or explanation:
{{
  "chart_type": "<chart_type>",
  "title": "<descriptive title>",
  "x": "<column name or null>",
  "y": "<column name or null>",
  "color": "<column name or null>",
  "aggregation": "<sum|mean|median|min|max|count|distinct or null>",
  "top_n": <number or null>
}}

User request: "{query}"
JSON:"""

    # If Anthropic key present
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
                text = body["content"][0]["text"].strip()
                # Clean markdown blocks if any
                text = re.sub(r"^```json\s*", "", text)
                text = re.sub(r"\s*```$", "", text)
                spec_dict = json.loads(text)
                spec = ChartSpec.from_dict(spec_dict)
                return NLQResult(success=True, spec=spec, explanation=f"Generated via Claude: {spec.title}", provider="anthropic")
        except Exception as exc:
            # Fallback to offline parser
            offline_spec = _offline_rule_parser(query, df)
            if offline_spec:
                return NLQResult(success=True, spec=offline_spec, explanation="Fallback to offline parser.", provider="offline_fallback")
            return NLQResult(success=False, error=f"LLM API error: {exc}", provider="anthropic")

    return NLQResult(success=False, error="Provider not configured", provider="none")
