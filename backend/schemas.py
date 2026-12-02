"""Pydantic request schemas for PyBI Studio REST API."""
from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class StepRequest(BaseModel):
    op: str
    params: dict[str, Any] = Field(default_factory=dict)
    description: str = ""


class OverrideTypeRequest(BaseModel):
    column: str
    target_type: str


class SwitchSourceRequest(BaseModel):
    sheet: str | None = None
    table: str | None = None


class SQLiteQueryRequest(BaseModel):
    query: str
    apply_as_dataset: bool = False


class ToggleCleanedRequest(BaseModel):
    use_cleaned: bool


class RecommendRequest(BaseModel):
    columns: list[str]


class NLQRequest(BaseModel):
    query: str


class FilterItem(BaseModel):
    column: str
    filter_type: str
    value: Any


class KPIRequest(BaseModel):
    title: str
    column: str
    agg: str = "sum"
    format_str: str = "number"
    prefix: str = ""
    suffix: str = ""


class ChartRenameRequest(BaseModel):
    title: str


class MLTrainRequest(BaseModel):
    target_col: str
    features: list[str]
    model_name: str = "random_forest"
    test_size: float = 0.2
    random_state: int = 42
    chronological: bool = False
    time_column: str | None = None


class MLCompareRequest(BaseModel):
    target_col: str
    features: list[str]
    task_type: str | None = None
    test_size: float = 0.2
    random_state: int = 42


class MLClusterRequest(BaseModel):
    features: list[str]
    k: int = 3
    random_state: int = 42


class MLPredictRequest(BaseModel):
    inputs: dict[str, Any]


class RecipeImportRequest(BaseModel):
    recipe_json: str | dict[str, Any]
