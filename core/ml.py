"""Explainable Machine Learning engine for non-programmers.

Automates:
- Auto-task detection (Classification vs Regression based on target cardinality & types)
- Intelligent feature selection (filtering out IDs, constant columns, high-cardinality text)
- Scikit-learn Pipelines (imputation -> scaling/one-hot -> model)
- Benchmarking against baseline models (mean / majority class)
- Plain-language explanations (R², MAE, Accuracy, F1, Confusion Matrix)
- Model-agnostic feature importance ranking
- Single-row What-If simulations and batch CSV scoring

Pure Python logic: no Streamlit imports -> fully unit-testable.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum
from typing import Any

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier, DummyRegressor
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor

from core.profiler import ColumnProfile, ID_NAME_PATTERN, SemType


class TaskType(StrEnum):
    CLASSIFICATION = "classification"
    REGRESSION = "regression"


@dataclass
class MLResult:
    task_type: TaskType
    model_name: str
    target_col: str
    features: list[str]
    metrics: dict[str, float]  # e.g. {"r2": 0.85, "mae": 12.3} or {"accuracy": 0.92, "f1": 0.91}
    baseline_metrics: dict[str, float]
    feature_importances: dict[str, float]  # feature -> percentage (0-100)
    importance_summary: str
    plain_language_takeaway: str
    confusion_matrix: list[list[int]] | None = None
    classes: list[str] | None = None
    actual_vs_predicted: dict[str, list] | None = None
    trained_pipeline: Any = None


def detect_task(
    target_col: str,
    df: pd.DataFrame,
    sem_type: SemType | None = None,
) -> TaskType:
    """Detect whether target column requires classification or regression."""
    if target_col not in df.columns:
        return TaskType.REGRESSION

    s = df[target_col]
    n_unique = s.nunique(dropna=True)

    if sem_type in (SemType.CATEGORICAL, SemType.BOOLEAN, SemType.TEXT) or not pd.api.types.is_numeric_dtype(s):
        return TaskType.CLASSIFICATION

    if n_unique <= 10 and not pd.api.types.is_float_dtype(s):
        return TaskType.CLASSIFICATION

    return TaskType.REGRESSION


def recommend_features(
    target_col: str,
    df: pd.DataFrame,
    profiles: list[ColumnProfile] | None = None,
) -> list[str]:
    """Select candidate feature columns, filtering out IDs, target, and constants."""
    prof_map = {p.name: p for p in (profiles or [])}
    candidates: list[str] = []

    for col in df.columns:
        if col == target_col:
            continue

        s = df[col]
        # Ignore constant columns
        if s.nunique(dropna=True) <= 1:
            continue

        # Ignore ID-like columns
        if ID_NAME_PATTERN.search(col):
            continue

        prof = prof_map.get(col)
        if prof and prof.sem_type == SemType.ID:
            continue

        # Ignore very high cardinality string/text columns
        if not pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s):
            if s.nunique(dropna=True) > 40:
                continue

        candidates.append(col)

    return candidates


def train_model(
    df: pd.DataFrame,
    target_col: str,
    feature_cols: list[str],
    task_type: TaskType,
    model_name: str = "random_forest",
    test_size: float = 0.2,
    random_state: int = 42,
) -> MLResult:
    """Build and train an explainable ML pipeline on df."""
    if target_col not in df.columns:
        raise ValueError(f"Target column '{target_col}' not found")

    valid_features = [c for c in feature_cols if c in df.columns and c != target_col]
    if not valid_features:
        raise ValueError("At least one valid feature column must be selected")

    # Clean missing target values
    clean_df = df.dropna(subset=[target_col]).copy()
    if len(clean_df) < 10:
        raise ValueError("Dataset has fewer than 10 rows with valid target values")

    X = clean_df[valid_features]
    y = clean_df[target_col]

    # Categorize features for preprocessing
    num_cols = [c for c in valid_features if pd.api.types.is_numeric_dtype(X[c])]
    cat_cols = [c for c in valid_features if c not in num_cols]

    transformers = []
    if num_cols:
        transformers.append((
            "num",
            Pipeline([
                ("imputer", SimpleImputer(strategy="median")),
                ("scaler", StandardScaler()),
            ]),
            num_cols,
        ))
    if cat_cols:
        transformers.append((
            "cat",
            Pipeline([
                ("imputer", SimpleImputer(strategy="most_frequent")),
                ("onehot", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
            ]),
            cat_cols,
        ))

    preprocessor = ColumnTransformer(transformers=transformers)

    # Instantiate model
    if task_type == TaskType.REGRESSION:
        y_train_test = pd.to_numeric(y, errors="coerce")
        # Drop rows where target failed conversion
        mask = y_train_test.notna()
        X = X[mask]
        y_train_test = y_train_test[mask]

        if model_name == "linear_regression":
            model = LinearRegression()
        elif model_name == "decision_tree":
            model = DecisionTreeRegressor(max_depth=5, random_state=random_state)
        else:
            model = RandomForestRegressor(n_estimators=50, max_depth=6, random_state=random_state)

        baseline = DummyRegressor(strategy="mean")
    else:
        y_train_test = y.astype(str)
        if model_name == "logistic_regression":
            model = LogisticRegression(max_iter=500, random_state=random_state)
        elif model_name == "decision_tree":
            model = DecisionTreeClassifier(max_depth=5, random_state=random_state)
        else:
            model = RandomForestClassifier(n_estimators=50, max_depth=6, random_state=random_state)

        baseline = DummyClassifier(strategy="most_frequent")

    # Train / Test split
    X_train, X_test, y_train, y_test = train_test_split(
        X, y_train_test, test_size=test_size, random_state=random_state
    )

    pipeline = Pipeline([("preprocessor", preprocessor), ("model", model)])

    # Fit baseline and pipeline
    baseline.fit(X_train, y_train)
    pipeline.fit(X_train, y_train)

    y_pred = pipeline.predict(X_test)
    y_base_pred = baseline.predict(X_test)

    # Compute evaluation metrics
    metrics: dict[str, float] = {}
    base_metrics: dict[str, float] = {}
    cm = None
    classes = None
    actual_pred_dict = None

    if task_type == TaskType.REGRESSION:
        r2 = round(float(r2_score(y_test, y_pred)), 3)
        mae = round(float(mean_absolute_error(y_test, y_pred)), 3)
        metrics = {"r2": r2, "mae": mae}

        base_mae = round(float(mean_absolute_error(y_test, y_base_pred)), 3)
        base_metrics = {"r2": 0.0, "mae": base_mae}

        takeaway = (
            f"The model explains {max(0, int(r2 * 100))}% of the variance in '{target_col}'. "
            f"On average, predictions are off by ±{mae:g} units (baseline simple average error is ±{base_mae:g})."
        )
        actual_pred_dict = {
            "actual": [float(x) for x in y_test.iloc[:100]],
            "predicted": [float(x) for x in y_pred[:100]],
        }
    else:
        acc = round(float(accuracy_score(y_test, y_pred)), 3)
        f1 = round(float(f1_score(y_test, y_pred, average="macro", zero_division=0)), 3)
        metrics = {"accuracy": acc, "f1_macro": f1}

        base_acc = round(float(accuracy_score(y_test, y_base_pred)), 3)
        base_metrics = {"accuracy": base_acc, "f1_macro": 0.0}

        takeaway = (
            f"The model achieves {round(acc * 100, 1)}% accuracy and an F1 score of {f1}. "
            f"Always guessing the most frequent class gives only {round(base_acc * 100, 1)}% accuracy."
        )

        from sklearn.metrics import confusion_matrix as sk_cm

        classes = sorted(list(set(y_train_test)))
        cm_arr = sk_cm(y_test, y_pred, labels=classes)
        cm = [[int(val) for val in row] for row in cm_arr]

    # Feature importances via permutation importance on test set
    importances: dict[str, float] = {}
    try:
        perm = permutation_importance(pipeline, X_test, y_test, n_repeats=5, random_state=random_state)
        raw_imp = [max(0.0, float(v)) for v in perm.importances_mean]
        total_imp = sum(raw_imp) or 1.0
        for col, imp in zip(valid_features, raw_imp):
            importances[col] = round((imp / total_imp) * 100, 1)
        # Sort descending
        importances = dict(sorted(importances.items(), key=lambda kv: kv[1], reverse=True))
    except Exception:
        # Fallback to equal importance if permutation fails
        importances = {col: round(100.0 / len(valid_features), 1) for col in valid_features}

    # Importance takeaway
    top_items = list(importances.items())
    if top_items and top_items[0][1] > 0:
        top_name, top_pct = top_items[0]
        imp_summary = f"'{top_name}' is the strongest driver ({top_pct}% relative importance)"
        if len(top_items) > 1 and top_items[1][1] > 0:
            imp_summary += f", followed by '{top_items[1][0]}' ({top_items[1][1]}%)."
        else:
            imp_summary += "."
    else:
        imp_summary = "All features contribute relatively equally to the model's predictions."

    return MLResult(
        task_type=task_type,
        model_name=model_name,
        target_col=target_col,
        features=valid_features,
        metrics=metrics,
        baseline_metrics=base_metrics,
        feature_importances=importances,
        importance_summary=imp_summary,
        plain_language_takeaway=takeaway,
        confusion_matrix=cm,
        classes=classes,
        actual_vs_predicted=actual_pred_dict,
        trained_pipeline=pipeline,
    )


def predict_single(result: MLResult, input_data: dict[str, Any]) -> Any:
    """Predict target value for a single input record."""
    if not result.trained_pipeline:
        raise ValueError("Model has not been trained")

    row_df = pd.DataFrame([input_data])
    pred = result.trained_pipeline.predict(row_df)[0]
    if result.task_type == TaskType.REGRESSION:
        return round(float(pred), 3)
    return str(pred)


def predict_batch(result: MLResult, new_df: pd.DataFrame) -> pd.DataFrame:
    """Score a full DataFrame and add 'predicted_<target>' column."""
    if not result.trained_pipeline:
        raise ValueError("Model has not been trained")

    scored = new_df.copy()
    pred = result.trained_pipeline.predict(scored[result.features])
    scored[f"predicted_{result.target_col}"] = pred
    return scored
