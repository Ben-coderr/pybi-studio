"""Replayable data preparation recipe.

A Recipe is an ordered list of declarative cleaning Steps (drop missing, fill,
cast, filter, derive, etc.) that can be:
- Executed sequentially on a DataFrame
- Inspected with before/after row & column counts
- Toggled on/off, reordered, or undone
- Serialized to/from JSON and replayed on a new dataset with matching columns

Pure Python logic: no Streamlit imports -> fully unit-testable.
"""
from __future__ import annotations

import json
import uuid
from dataclasses import asdict, dataclass, field
from typing import Any

import pandas as pd

from core.transforms import TRANSFORM_REGISTRY, TransformError


@dataclass
class StepExecutionResult:
    step_id: str
    op: str
    success: bool
    error: str | None = None
    rows_before: int = 0
    rows_after: int = 0
    cols_before: int = 0
    cols_after: int = 0


@dataclass
class Step:
    op: str
    params: dict[str, Any] = field(default_factory=dict)
    enabled: bool = True
    description: str = ""
    id: str = field(default_factory=lambda: str(uuid.uuid4())[:8])

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Step:
        return cls(
            id=data.get("id", str(uuid.uuid4())[:8]),
            op=data["op"],
            params=data.get("params", {}),
            enabled=data.get("enabled", True),
            description=data.get("description", ""),
        )


class Recipe:
    """An ordered list of cleaning steps."""

    def __init__(self, steps: list[Step] | None = None) -> None:
        self.steps: list[Step] = list(steps or [])

    def add_step(self, op: str, params: dict[str, Any], description: str = "") -> Step:
        if op not in TRANSFORM_REGISTRY:
            raise TransformError(f"Unknown operation '{op}'")
        step = Step(op=op, params=params, description=description)
        self.steps.append(step)
        return step

    def remove_step(self, step_id: str) -> bool:
        for i, s in enumerate(self.steps):
            if s.id == step_id:
                self.steps.pop(i)
                return True
        return False

    def toggle_step(self, step_id: str, enabled: bool | None = None) -> bool:
        for s in self.steps:
            if s.id == step_id:
                s.enabled = not s.enabled if enabled is None else enabled
                return True
        return False

    def move_step(self, step_id: str, direction: int) -> bool:
        """Move step up (direction=-1) or down (direction=1)."""
        for i, s in enumerate(self.steps):
            if s.id == step_id:
                target = i + direction
                if 0 <= target < len(self.steps):
                    self.steps[i], self.steps[target] = self.steps[target], self.steps[i]
                    return True
                return False
        return False

    def undo(self) -> Step | None:
        return self.steps.pop() if self.steps else None

    def validate(self, df: pd.DataFrame) -> tuple[bool, list[str]]:
        """Check whether the recipe can be safely applied to df."""
        issues: list[str] = []
        cols = set(df.columns)

        for s in self.steps:
            if not s.enabled:
                continue
            # Check referenced columns
            col = s.params.get("column")
            if col and col not in cols:
                issues.append(f"Step '{s.op}': column '{col}' does not exist")
            cols_list = s.params.get("columns")
            if cols_list:
                missing = [c for c in cols_list if c not in cols]
                if missing:
                    issues.append(f"Step '{s.op}': columns {missing} do not exist")

        return len(issues) == 0, issues

    def apply(self, df: pd.DataFrame) -> tuple[pd.DataFrame, list[StepExecutionResult]]:
        """Apply all enabled steps in sequence to df."""
        current_df = df.copy()
        results: list[StepExecutionResult] = []

        for step in self.steps:
            if not step.enabled:
                continue

            r_before, c_before = current_df.shape
            func = TRANSFORM_REGISTRY.get(step.op)
            if not func:
                results.append(
                    StepExecutionResult(
                        step_id=step.id,
                        op=step.op,
                        success=False,
                        error=f"Unregistered transform '{step.op}'",
                        rows_before=r_before,
                        rows_after=r_before,
                        cols_before=c_before,
                        cols_after=c_before,
                    )
                )
                continue

            try:
                # Pass params as keyword arguments
                transformed = func(current_df, **step.params)
                r_after, c_after = transformed.shape
                results.append(
                    StepExecutionResult(
                        step_id=step.id,
                        op=step.op,
                        success=True,
                        rows_before=r_before,
                        rows_after=r_after,
                        cols_before=c_before,
                        cols_after=c_after,
                    )
                )
                current_df = transformed
            except Exception as exc:
                results.append(
                    StepExecutionResult(
                        step_id=step.id,
                        op=step.op,
                        success=False,
                        error=str(exc),
                        rows_before=r_before,
                        rows_after=r_before,
                        cols_before=c_before,
                        cols_after=c_before,
                    )
                )

        return current_df, results

    def to_dict(self) -> dict[str, Any]:
        return {"version": 1, "steps": [s.to_dict() for s in self.steps]}

    def to_json(self, indent: int = 2) -> str:
        return json.dumps(self.to_dict(), indent=indent)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Recipe:
        steps = [Step.from_dict(s) for s in data.get("steps", [])]
        return cls(steps=steps)

    @classmethod
    def from_json(cls, json_str: str) -> Recipe:
        data = json.loads(json_str)
        return cls.from_dict(data)

    def __len__(self) -> int:
        return len(self.steps)

    def __iter__(self):
        return iter(self.steps)
