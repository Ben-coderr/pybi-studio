"""Dashboard data model, persistence, and serialization.

A Dashboard combines:
- A cleaning Recipe (applied first to raw data)
- Global Filter specs (applied to prepared data)
- KPI indicator specs
- Chart tile specs

Stored as `.pybi.json` to allow full reusability and export.
Pure Python logic: no Streamlit imports -> fully unit-testable.
"""
from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

from core.charts import ChartSpec
from core.filters import FilterSpec
from core.kpis import KPISpec
from core.recipe import Recipe


@dataclass
class DashboardSpec:
    name: str = "My Dashboard"
    version: int = 1
    kpis: list[KPISpec] = field(default_factory=list)
    charts: list[ChartSpec] = field(default_factory=list)
    filters: list[FilterSpec] = field(default_factory=list)
    recipe: Recipe = field(default_factory=Recipe)

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "version": self.version,
            "kpis": [k.to_dict() for k in self.kpis],
            "charts": [c.to_dict() for c in self.charts],
            "filters": [f.to_dict() for f in self.filters],
            "recipe": self.recipe.to_dict(),
        }

    def to_json(self, indent: int = 2) -> str:
        return json.dumps(self.to_dict(), indent=indent)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> DashboardSpec:
        kpis = [KPISpec.from_dict(k) for k in data.get("kpis", [])]
        charts = [ChartSpec.from_dict(c) for c in data.get("charts", [])]
        filters = [FilterSpec.from_dict(f) for f in data.get("filters", [])]
        recipe_data = data.get("recipe", {})
        recipe = Recipe.from_dict(recipe_data) if isinstance(recipe_data, dict) else Recipe()

        return cls(
            name=data.get("name", "My Dashboard"),
            version=data.get("version", 1),
            kpis=kpis,
            charts=charts,
            filters=filters,
            recipe=recipe,
        )

    @classmethod
    def from_json(cls, json_str: str) -> DashboardSpec:
        return cls.from_dict(json.loads(json_str))

    def save_file(self, filepath: str | Path) -> None:
        Path(filepath).write_text(self.to_json(), encoding="utf-8")

    @classmethod
    def load_file(cls, filepath: str | Path) -> DashboardSpec:
        content = Path(filepath).read_text(encoding="utf-8")
        return cls.from_json(content)
