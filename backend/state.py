"""In-memory session state management for PyBI Studio backend."""
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import pandas as pd

from core.charts import ChartSpec
from core.dashboard import DashboardSpec
from core.filters import FilterSpec
from core.kpis import KPISpec
from core.loader import LoadReport, load_file
from core.ml import MLResult
from core.profiler import ColumnProfile, SemType, profile_dataframe
from core.recipe import Recipe

SAMPLE_DIR = Path(__file__).resolve().parent.parent / "sample_data"


@dataclass
class AppSession:
    dataset_name: str = ""
    raw_df: pd.DataFrame | None = None
    typed_df: pd.DataFrame | None = None
    working_df: pd.DataFrame | None = None
    load_report: LoadReport | None = None
    profiles: list[ColumnProfile] = field(default_factory=list)
    type_failures: dict[str, int] = field(default_factory=dict)
    recipe: Recipe = field(default_factory=Recipe)
    kpis: list[KPISpec] = field(default_factory=list)
    charts: list[ChartSpec] = field(default_factory=list)
    filters: list[FilterSpec] = field(default_factory=list)
    ml_result: MLResult | None = None

    def set_dataset(self, name: str, df: pd.DataFrame, report: LoadReport) -> None:
        self.dataset_name = name
        self.raw_df = df.copy()
        self.load_report = report
        self.profiles = profile_dataframe(df)
        self.typed_df = df.copy()
        self.type_failures = {}
        self.recipe = Recipe()
        self.kpis = []
        self.charts = []
        self.filters = []
        self.ml_result = None
        self.recompute_working_df()

    def recompute_working_df(self) -> None:
        if self.typed_df is None:
            self.working_df = None
            return
        cleaned, _ = self.recipe.apply(self.typed_df)
        self.working_df = cleaned

    def override_type(self, col: str, sem_type_str: str) -> None:
        if self.typed_df is None:
            return
        try:
            target_sem = SemType(sem_type_str)
        except Exception:
            return
        for p in self.profiles:
            if p.name == col:
                p.sem_type = target_sem
        self.recompute_working_df()


# Global default session for local single-user execution
session = AppSession()
