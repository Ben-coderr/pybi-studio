"""In-memory session state and performance cache manager for PyBI Studio backend."""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import pandas as pd

from core.charts import ChartSpec
from core.filters import FilterSpec
from core.kpis import KPISpec
from core.loader import LoadReport
from core.ml import MLResult
from core.profiler import ColumnProfile, SemType, apply_types, profile_dataframe
from core.recipe import Recipe

ROOT_DIR = Path(__file__).resolve().parent.parent
SAMPLE_DIR = ROOT_DIR / "sample_data"
SETTINGS_FILE = ROOT_DIR / ".pybi_settings.json"

DEFAULT_SETTINGS: dict[str, Any] = {
    "mode": "light",  # "light" | "dark" — the only visual setting since the brand refresh
    "previewRows": 25,
    "decimals": 2,
    "defaultSeed": 42,
    "defaultTestSplit": 20,
}


def fig_to_dict(fig: Any) -> dict[str, Any]:
    return json.loads(fig.to_json())


@dataclass
class AppSession:
    dataset_name: str = ""
    raw_bytes: bytes | None = None
    raw_df: pd.DataFrame | None = None
    typed_df: pd.DataFrame | None = None
    working_df: pd.DataFrame | None = None
    use_cleaned: bool = True
    load_report: LoadReport | None = None
    profiles: list[ColumnProfile] = field(default_factory=list)
    detected_types: dict[str, str] = field(default_factory=dict)
    type_failures: dict[str, int] = field(default_factory=dict)
    recipe: Recipe = field(default_factory=Recipe)
    kpis: list[KPISpec] = field(default_factory=list)
    charts: list[ChartSpec] = field(default_factory=list)
    filters: list[FilterSpec] = field(default_factory=list)
    ml_result: MLResult | None = None
    step_errors: dict[str, str] = field(default_factory=dict)
    cache_version: int = 0
    _cached_quality: tuple[int, Any] | None = None
    _cached_corr: tuple[int, dict[str, Any]] | None = None
    _cached_insights: tuple[int, list[dict[str, Any]]] | None = None

    @property
    def active_df(self) -> pd.DataFrame | None:
        if self.use_cleaned:
            return self.working_df
        return self.typed_df

    @property
    def active_profiles(self) -> list[ColumnProfile]:
        df = self.active_df
        if df is None:
            return []
        if not self.use_cleaned or len(self.recipe.steps) == 0:
            return self.profiles
        # Re-profile working_df columns that may have been derived/cast/dropped
        # Profiles describe typed_df (incl. user type overrides); keep them for any
        # column whose typed dtype is unchanged by the recipe.
        prof_map = {p.name: p for p in self.profiles}
        typed = self.typed_df
        res: list[ColumnProfile] = []
        for col in df.columns:
            if (
                col in prof_map
                and typed is not None
                and col in typed.columns
                and str(df[col].dtype) == str(typed[col].dtype)
            ):
                res.append(prof_map[col])
            else:
                from core.profiler import profile_column

                res.append(profile_column(df[col]))
        return res

    def invalidate_cache(self) -> None:
        self.cache_version += 1
        self._cached_quality = None
        self._cached_corr = None
        self._cached_insights = None

    def set_dataset(
        self,
        name: str,
        df: pd.DataFrame,
        report: LoadReport,
        raw_bytes: bytes | None = None,
    ) -> None:
        self.dataset_name = name
        self.raw_bytes = raw_bytes
        self.raw_df = df.copy()
        self.load_report = report
        self.profiles = profile_dataframe(df)
        self.detected_types = {p.name: p.sem_type.value for p in self.profiles}
        col_types = {p.name: p.sem_type.value for p in self.profiles}
        date_formats = {p.name: p.date_format for p in self.profiles}
        self.typed_df, self.type_failures = apply_types(df, col_types, date_formats)
        self.use_cleaned = True
        self.recipe = Recipe()
        self.kpis = []
        self.charts = []
        self.filters = []
        self.ml_result = None
        self.recompute_working_df()

    def recompute_working_df(self) -> None:
        if self.typed_df is None:
            self.working_df = None
            self.step_errors = {}
            self.invalidate_cache()
            return
        cleaned, results = self.recipe.apply(self.typed_df)
        self.step_errors = {r.step_id: r.error or "failed" for r in results if not r.success}
        self.working_df = cleaned
        self.invalidate_cache()

    def override_type(self, col: str, sem_type_str: str) -> None:
        if self.raw_df is None:
            return
        try:
            target_sem = SemType(sem_type_str)
        except Exception:
            return
        for p in self.profiles:
            if p.name == col:
                p.sem_type = target_sem
        col_types = {p.name: p.sem_type.value for p in self.profiles}
        date_formats = {p.name: p.date_format for p in self.profiles}
        self.typed_df, self.type_failures = apply_types(self.raw_df, col_types, date_formats)
        self.recompute_working_df()

    def reset_types(self) -> None:
        if self.raw_df is None:
            return
        self.profiles = profile_dataframe(self.raw_df)
        col_types = {p.name: p.sem_type.value for p in self.profiles}
        date_formats = {p.name: p.date_format for p in self.profiles}
        self.typed_df, self.type_failures = apply_types(self.raw_df, col_types, date_formats)
        self.recompute_working_df()

    def reset_all(self) -> None:
        self.dataset_name = ""
        self.raw_bytes = None
        self.raw_df = None
        self.typed_df = None
        self.working_df = None
        self.use_cleaned = True
        self.load_report = None
        self.profiles = []
        self.detected_types = {}
        self.type_failures = {}
        self.recipe = Recipe()
        self.kpis = []
        self.charts = []
        self.filters = []
        self.ml_result = None
        self.invalidate_cache()

    @staticmethod
    def _clean_settings(data: dict[str, Any]) -> dict[str, Any]:
        """Keep known keys only; old theme names (midnight, ocean...) become "dark"."""
        merged = {**DEFAULT_SETTINGS, **{k: v for k, v in data.items() if k in DEFAULT_SETTINGS}}
        if merged["mode"] not in ("light", "dark"):
            merged["mode"] = "dark"
        return merged

    def load_settings(self) -> dict[str, Any]:
        try:
            if SETTINGS_FILE.exists():
                return self._clean_settings(json.loads(SETTINGS_FILE.read_text(encoding="utf-8")))
        except Exception:
            pass
        return dict(DEFAULT_SETTINGS)

    def save_settings(self, settings: dict[str, Any]) -> dict[str, Any]:
        merged = self._clean_settings(settings)
        try:
            SETTINGS_FILE.write_text(json.dumps(merged, indent=2), encoding="utf-8")
        except Exception:
            pass
        return merged


session = AppSession()
