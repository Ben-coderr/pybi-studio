"""Explainable Machine Learning engine for non-programmers.

Supports:
- 6 Regression models: Linear, Ridge (L2), SVR (RBF), Decision Tree, Random Forest, Gradient Boosting
- 6 Classification models: Logistic Regression, SVC (RBF), Gaussian Naive Bayes, Decision Tree, Random Forest, Gradient Boosting
- Unsupervised Clustering: K-Means + Elbow Inertia scan + 2D PCA projection
- Side-by-side Model Comparison leaderboard on identical train/test splits
- Chronological (time-series) or random train/test splitting
- Dummy baseline comparison, permutation/native feature importance, What-If single & batch prediction
- Safe pandas nullable dtype (pd.NA) sanitization for scikit-learn 1.8+
"""
from __future__ import annotations

import math
import time
from dataclasses import dataclass, field
from enum import StrEnum
from typing import Any

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.compose import ColumnTransformer
from sklearn.decomposition import PCA
from sklearn.dummy import DummyClassifier, DummyRegressor
from sklearn.ensemble import (
    GradientBoostingClassifier,
    GradientBoostingRegressor,
    RandomForestClassifier,
    RandomForestRegressor,
)
from sklearn.impute import SimpleImputer
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LinearRegression, LogisticRegression, Ridge
from sklearn.metrics import (
    accuracy_score,
    balanced_accuracy_score,
    confusion_matrix as sk_cm,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_recall_fscore_support,
    r2_score,
)
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import GaussianNB
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.svm import SVC, SVR
from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor

from core.profiler import ColumnProfile, ID_NAME_PATTERN, SemType


class TaskType(StrEnum):
    CLASSIFICATION = "classification"
    REGRESSION = "regression"


ML_MODEL_GUIDE: list[dict[str, Any]] = [
    {
        "id": "linear_regression",
        "aliases": ["linear"],
        "name": "Linear Regression",
        "task": "regression",
        "badge": "Baseline · Explainable",
        "overview": "Fits a linear hyperplane minimizing Ordinary Least Squares residuals between predicted and actual continuous targets.",
        "importance": "Serves as the fast, transparent benchmark in every regression workflow—showing immediately how much linear signal exists.",
        "featureImportanceRole": "Measured via permutation error increase or standardized linear weights.",
        "bestFor": "Continuous targets with linear relationships and transparent auditability.",
        "watchOut": "Sensitive to extreme outliers, collinear features, and curved non-linear patterns.",
    },
    {
        "id": "ridge",
        "aliases": ["ridge_regression"],
        "name": "Ridge Regression (L2)",
        "task": "regression",
        "badge": "Regularized · Stable",
        "overview": "Adds an L2 penalty (alpha=1.0) on squared coefficients after StandardScaler normalization to prevent weight explosion.",
        "importance": "Prevents overfitting and stabilizes predictions when numeric predictors are correlated.",
        "featureImportanceRole": "Evaluates standardized feature contributions cleanly across correlated predictors.",
        "bestFor": "Datasets with many correlated numeric or one-hot encoded predictors.",
        "watchOut": "Keeps all predictors active rather than zeroing out irrelevant columns.",
    },
    {
        "id": "svr",
        "aliases": ["svm"],
        "name": "Support Vector Regressor (SVR)",
        "task": "regression",
        "badge": "Kernel · Non-Linear",
        "overview": "Uses an RBF kernel on scaled features to fit a smooth non-linear regression tube resilient to small noise.",
        "importance": "Captures smooth curved relationships that linear and ridge models miss.",
        "featureImportanceRole": "Computed model-agnostically via permutation importance on the held-out test set.",
        "bestFor": "Medium-sized datasets with smooth non-linear trends.",
        "watchOut": "Slower on very large row counts (>20k rows).",
    },
    {
        "id": "decision_tree",
        "aliases": ["tree", "tree_reg"],
        "name": "Decision Tree Regressor",
        "task": "regression",
        "badge": "Rule-Based · Interpretable",
        "overview": "Recursively partitions records into threshold rules (max_depth=5) minimizing within-leaf variance.",
        "importance": "Turns non-linear feature thresholds into easy-to-follow decision splits without scaling requirements.",
        "featureImportanceRole": "Measures variance reduction across splits and permutation error impact.",
        "bestFor": "Data with sharp thresholds and non-linear interactions.",
        "watchOut": "A single tree can overfit noisy data compared to Random Forest ensembles.",
    },
    {
        "id": "random_forest",
        "aliases": ["rf", "rf_reg"],
        "name": "Random Forest Regressor",
        "task": "regression",
        "badge": "Ensemble · High Accuracy",
        "overview": "Trains an ensemble of 50 Decision Trees on bootstrap samples and random feature subsets, averaging predictions.",
        "importance": "Typically delivers top out-of-the-box tabular accuracy while smoothing out single-tree variance.",
        "featureImportanceRole": "Ranks true predictive drivers reliably via permutation impact on unseen test rows.",
        "bestFor": "General-purpose tabular business, sensor, and financial forecasting.",
        "watchOut": "Cannot extrapolate beyond the min/max target range seen during training.",
    },
    {
        "id": "gradient_boosting",
        "aliases": ["gb", "gbr"],
        "name": "Gradient Boosting Regressor",
        "task": "regression",
        "badge": "Boosted · Precision",
        "overview": "Builds trees sequentially where each new tree learns to correct the residual errors of the previous ensemble.",
        "importance": "Often achieves the lowest error (MAE/RMSE) on structured tabular datasets.",
        "featureImportanceRole": "Highlights subtle non-linear drivers via permutation scoring.",
        "bestFor": "Structured business and engineering datasets demanding maximum accuracy.",
        "watchOut": "Takes slightly longer to train than linear baselines.",
    },
    {
        "id": "logistic_regression",
        "aliases": ["logistic", "linear"],
        "name": "Logistic Regression",
        "task": "classification",
        "badge": "Baseline · Probabilistic",
        "overview": "Applies the sigmoid/softmax function to scaled predictors to output calibrated class probabilities and linear boundaries.",
        "importance": "Industry-standard baseline for binary and multi-class classification (churn, pass/fail, failure risk).",
        "featureImportanceRole": "Ranks predictors by permutation impact on classification accuracy.",
        "bestFor": "Interpretable classification and well-calibrated risk scoring.",
        "watchOut": "Assumes roughly linear separation between classes in feature space.",
    },
    {
        "id": "svc",
        "aliases": ["svm"],
        "name": "Support Vector Classifier (SVC)",
        "task": "classification",
        "badge": "Max-Margin · Kernel",
        "overview": "Finds the maximum-margin decision boundary in high-dimensional RBF kernel space.",
        "importance": "Separates complex, intertwined class clusters that linear classifiers cannot divide.",
        "featureImportanceRole": "Evaluated model-agnostically via test-set permutation importance.",
        "bestFor": "Compact-to-medium datasets with curved class boundaries.",
        "watchOut": "Scaling matters (handled automatically in the preprocessing pipeline).",
    },
    {
        "id": "naive_bayes",
        "aliases": ["nb"],
        "name": "Gaussian Naive Bayes",
        "task": "classification",
        "badge": "Ultra-Fast · Probabilistic",
        "overview": "Applies Bayes' theorem assuming features follow Gaussian distributions within each target class.",
        "importance": "Blazingly fast to train and acts as a strong probabilistic sanity check on small datasets.",
        "featureImportanceRole": "Measured via test-set permutation accuracy drop.",
        "bestFor": "Fast prototyping, small datasets, and noisy telemetry.",
        "watchOut": "Assumes conditional independence across predictors.",
    },
    {
        "id": "decision_tree_clf",
        "aliases": ["decision_tree", "tree", "tree_clf"],
        "name": "Decision Tree Classifier",
        "task": "classification",
        "badge": "Rule-Based · Interpretable",
        "overview": "Learns transparent if-then threshold rules maximizing Gini class purity (max_depth=5).",
        "importance": "Produces auditable business rules suitable for compliance and risk explanations.",
        "featureImportanceRole": "Identifies the strongest splitting features near the root.",
        "bestFor": "Clear classification rules and quick diagnostic splits.",
        "watchOut": "Less stable on small sample changes than ensemble forests.",
    },
    {
        "id": "random_forest_clf",
        "aliases": ["random_forest", "rf", "rf_clf"],
        "name": "Random Forest Classifier",
        "task": "classification",
        "badge": "Ensemble · Top Performer",
        "overview": "Combines 50 randomized Decision Tree Classifiers via majority vote to reduce overfitting.",
        "importance": "Best general-purpose classifier for mixed numeric and categorical business tables.",
        "featureImportanceRole": "Provides robust, stable driver rankings across all predictors.",
        "bestFor": "Churn, defect/failure detection, and multi-class operational prediction.",
        "watchOut": "Inspect Precision, Recall, F1, and Confusion Matrix—not Accuracy alone—on imbalanced classes.",
    },
    {
        "id": "gradient_boosting_clf",
        "aliases": ["gradient_boosting", "gb", "gbc"],
        "name": "Gradient Boosting Classifier",
        "task": "classification",
        "badge": "Boosted · High F1",
        "overview": "Sequentially fits shallow trees focusing on hard-to-classify boundary samples.",
        "importance": "Excels on imbalanced or subtle classification problems like equipment failure detection.",
        "featureImportanceRole": "Captures subtle interaction drivers via permutation importance.",
        "bestFor": "High-precision tabular classification tasks.",
        "watchOut": "Slightly slower than single trees or Naive Bayes.",
    },
    {
        "id": "kmeans",
        "aliases": [],
        "name": "K-Means Clustering (+ PCA)",
        "task": "clustering",
        "badge": "Unsupervised · Segmentation",
        "overview": "Discovers K natural groups without a target label, computes an Elbow Inertia scan, and projects segments into 2D PCA space.",
        "importance": "Uncovers hidden customer personas or operating regimes when no labeled outcome exists.",
        "featureImportanceRole": "All selected numeric features are standardized jointly before Euclidean clustering.",
        "bestFor": "Customer segmentation, anomaly regimes, and exploratory grouping.",
        "watchOut": "Use the Elbow Inertia curve to select K where inertia gains flatten.",
    },
]


@dataclass
class MLResult:
    task_type: TaskType
    model_name: str
    target_col: str
    features: list[str]
    metrics: dict[str, float]
    baseline_metrics: dict[str, float]
    feature_importances: dict[str, float]
    importance_summary: str
    plain_language_takeaway: str
    train_metrics: dict[str, float] = field(default_factory=dict)
    split_info: dict[str, int] = field(default_factory=dict)
    confusion_matrix: list[list[int]] | None = None
    classes: list[str] | None = None
    actual_vs_predicted: dict[str, list] | None = None
    test_samples: list[dict[str, Any]] = field(default_factory=list)
    trained_pipeline: Any = None
    # Honest go/no-go assessment: {"level": "useful"|"weak"|"not_useful", "message": str}
    verdict: dict[str, Any] = field(default_factory=dict)
    # False when permutation importance could not be computed (UI must say "unavailable")
    importance_available: bool = True
    # Training-time kind of each feature ("numeric"|"bool"|"datetime"|"categorical"),
    # used to coerce What-If / batch inputs to the same representation as training.
    feature_kinds: dict[str, str] = field(default_factory=dict)


def _sanitize_features(X: pd.DataFrame) -> pd.DataFrame:
    """Convert pandas nullable dtypes (pd.NA / Int64 / boolean / string) to numpy-safe dtypes for sklearn."""
    out = pd.DataFrame(index=X.index)
    for col in X.columns:
        s = X[col]
        if pd.api.types.is_bool_dtype(s):
            out[col] = s.astype("float64")  # True->1.0, False->0.0, pd.NA->np.nan
        elif pd.api.types.is_numeric_dtype(s):
            out[col] = pd.to_numeric(s, errors="coerce").astype("float64")
        elif pd.api.types.is_datetime64_any_dtype(s):
            # Convert datetimes to numeric epoch days so ML pipelines can learn from dates safely
            dt = pd.to_datetime(s, errors="coerce")
            out[col] = (dt.astype("int64") // 86_400_000_000_000).where(dt.notna(), np.nan).astype("float64")
        else:
            vals = s.astype(object).where(s.notna(), np.nan)
            out[col] = vals.map(lambda v: np.nan if pd.isna(v) else str(v))
    return out


def _feature_kinds(X: pd.DataFrame) -> dict[str, str]:
    """Record how each raw feature column was represented at training time."""
    kinds: dict[str, str] = {}
    for col in X.columns:
        s = X[col]
        if pd.api.types.is_bool_dtype(s):
            kinds[col] = "bool"
        elif pd.api.types.is_numeric_dtype(s):
            kinds[col] = "numeric"
        elif pd.api.types.is_datetime64_any_dtype(s):
            kinds[col] = "datetime"
        else:
            kinds[col] = "categorical"
    return kinds


_TRUE_STRINGS = {"true", "1", "yes", "y", "t", "oui", "vrai"}
_FALSE_STRINGS = {"false", "0", "no", "n", "f", "non", "faux"}


def _is_missing(v: Any) -> bool:
    if v is None:
        return True
    if isinstance(v, str):
        return v.strip() == ""
    try:
        return bool(pd.isna(v))
    except (TypeError, ValueError):
        return False


def _coerce_to_kinds(frame: pd.DataFrame, kinds: dict[str, str]) -> pd.DataFrame:
    """Coerce raw input values (often strings from a form/CSV) to the dtypes seen in training."""
    out = pd.DataFrame(index=frame.index)
    for col in frame.columns:
        s = frame[col]
        kind = kinds.get(col)
        if kind == "datetime":
            if pd.api.types.is_datetime64_any_dtype(s):
                dt = s
            else:
                dt = pd.to_datetime(s.astype(object).where(~s.map(_is_missing), None), errors="coerce")
            if getattr(dt.dt, "tz", None) is not None:
                dt = dt.dt.tz_localize(None)
            out[col] = dt
        elif kind == "bool":
            def _to_bool(v: Any) -> float:
                if _is_missing(v):
                    return np.nan
                if isinstance(v, (bool, np.bool_)):
                    return float(v)
                sv = str(v).strip().lower()
                if sv in _TRUE_STRINGS:
                    return 1.0
                if sv in _FALSE_STRINGS:
                    return 0.0
                num = pd.to_numeric(sv, errors="coerce")
                return float(num != 0) if pd.notna(num) else np.nan
            out[col] = s.map(_to_bool).astype("float64")
        elif kind == "numeric":
            out[col] = pd.to_numeric(s.map(lambda v: np.nan if _is_missing(v) else v), errors="coerce").astype("float64")
        elif kind == "categorical":
            out[col] = s.map(lambda v: np.nan if _is_missing(v) else str(v)).astype(object)
        else:
            out[col] = s
    return out


def _prepare_inference_frame(result: "MLResult", frame: pd.DataFrame) -> pd.DataFrame:
    kinds = result.feature_kinds or {}
    coerced = _coerce_to_kinds(frame[result.features], kinds) if kinds else frame[result.features].infer_objects()
    return _sanitize_features(coerced)


def _can_stratify(y: pd.Series, test_size: float) -> bool:
    """Stratify only when every class has >= 2 rows and both splits can hold every class."""
    counts = y.value_counts()
    if len(counts) < 2 or counts.min() < 2:
        return False
    n = len(y)
    n_test = int(math.ceil(n * test_size)) if test_size < 1 else int(test_size)
    return n_test >= len(counts) and (n - n_test) >= len(counts)


def _regression_verdict(r2: float, mae: float, base_mae: float, test_n: int) -> dict[str, Any]:
    improvement = (base_mae - mae) / base_mae if base_mae > 0 else 0.0
    if r2 < 0.1 or improvement < 0.05:
        level = "not_useful"
        message = (
            "This model is not reliably better than always guessing the average. "
            "Don't use it for decisions."
        )
    elif r2 < 0.4:
        level = "weak"
        message = (
            "This model is only a little better than always guessing the average. "
            "Use it as a rough hint, not for important decisions."
        )
    else:
        level = "useful"
        message = (
            "This model predicts clearly better than always guessing the average. "
            "It is reasonable to use it, but double-check unusual cases."
        )
    if test_n < 20:
        message += f" Note: it was only checked on {test_n} rows, so these numbers are uncertain."
    return {
        "level": level,
        "message": message,
        "score": round(float(r2), 4),
        "baseline_score": 0.0,
        "improvement_pct": round(float(improvement) * 100, 1),
        "metric": "r2",
        "test_rows": int(test_n),
    }


def _classification_verdict(
    f1_m: float, base_f1: float, bal_acc: float, n_classes: int, test_n: int
) -> dict[str, Any]:
    chance = 1.0 / max(2, n_classes)
    # 0 = no better than guessing, 1 = perfect, on the balanced-accuracy scale
    lift = (bal_acc - chance) / (1.0 - chance) if chance < 1 else 0.0
    f1_gain = f1_m - base_f1
    if lift < 0.1 or f1_gain < 0.02:
        level = "not_useful"
        message = (
            "This model is not reliably better than always guessing the most common answer. "
            "Don't use it for decisions."
        )
    elif lift < 0.4 or f1_m < 0.6:
        level = "weak"
        message = (
            "This model is only somewhat better than always guessing the most common answer, "
            "and it still misses many cases. Use it as a rough hint, not for important decisions."
        )
    else:
        level = "useful"
        message = (
            "This model tells the groups apart clearly better than always guessing the most common answer. "
            "It is reasonable to use it, but double-check the cases it gets wrong."
        )
    if test_n < 20:
        message += f" Note: it was only checked on {test_n} rows, so these numbers are uncertain."
    return {
        "level": level,
        "message": message,
        "score": round(float(f1_m), 4),
        "baseline_score": round(float(base_f1), 4),
        "improvement_pct": round(float(f1_gain) * 100, 1),
        "metric": "f1_macro",
        "test_rows": int(test_n),
    }


def detect_task(
    target_col: str,
    df: pd.DataFrame,
    sem_type: SemType | str | None = None,
) -> TaskType:
    """Detect whether target column requires classification or regression."""
    if target_col not in df.columns:
        return TaskType.REGRESSION

    s = df[target_col]
    n_unique = s.nunique(dropna=True)

    sem_str = sem_type.value if isinstance(sem_type, SemType) else str(sem_type or "")
    if sem_str in (SemType.CATEGORICAL.value, SemType.BOOLEAN.value, SemType.TEXT.value) or not pd.api.types.is_numeric_dtype(s):
        return TaskType.CLASSIFICATION

    if n_unique <= 10 and not pd.api.types.is_float_dtype(s):
        return TaskType.CLASSIFICATION

    return TaskType.REGRESSION


def recommend_features(
    target_col: str,
    df: pd.DataFrame,
    profiles: list[ColumnProfile] | None = None,
) -> list[str]:
    """Select candidate feature columns, excluding target, IDs, constants, and high-cardinality text."""
    prof_map = {p.name: p for p in (profiles or [])}
    candidates: list[str] = []

    for col in df.columns:
        if col == target_col:
            continue
        s = df[col]
        if s.nunique(dropna=True) <= 1:
            continue
        if ID_NAME_PATTERN.search(col):
            continue
        prof = prof_map.get(col)
        if prof and prof.sem_type == SemType.ID:
            continue
        if not pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s):
            if pd.api.types.is_datetime64_any_dtype(s):
                continue
            if s.nunique(dropna=True) > 40:
                continue
        candidates.append(col)

    return candidates


def _normalize_model_key(model_name: str, task_type: TaskType) -> str:
    key = model_name.lower().strip()
    if task_type == TaskType.REGRESSION:
        mapping = {
            "linear": "linear_regression",
            "linear_regression": "linear_regression",
            "ridge": "ridge",
            "ridge_regression": "ridge",
            "svr": "svr",
            "svm": "svr",
            "tree": "decision_tree",
            "decision_tree": "decision_tree",
            "rf": "random_forest",
            "random_forest": "random_forest",
            "gb": "gradient_boosting",
            "gradient_boosting": "gradient_boosting",
        }
        return mapping.get(key, "random_forest")

    mapping = {
        "linear": "logistic_regression",
        "logistic": "logistic_regression",
        "logistic_regression": "logistic_regression",
        "svc": "svc",
        "svm": "svc",
        "nb": "naive_bayes",
        "naive_bayes": "naive_bayes",
        "gaussian_nb": "naive_bayes",
        "tree": "decision_tree",
        "decision_tree": "decision_tree",
        "rf": "random_forest",
        "random_forest": "random_forest",
        "gb": "gradient_boosting",
        "gradient_boosting": "gradient_boosting",
    }
    return mapping.get(key, "random_forest")


def _build_estimator(canonical_name: str, task_type: TaskType, random_state: int):
    if task_type == TaskType.REGRESSION:
        if canonical_name == "linear_regression":
            return LinearRegression(), "Linear Regression"
        if canonical_name == "ridge":
            return Ridge(alpha=1.0), "Ridge Regression (L2)"
        if canonical_name == "svr":
            return SVR(kernel="rbf", C=1.0), "Support Vector Regressor (SVR)"
        if canonical_name == "decision_tree":
            return DecisionTreeRegressor(max_depth=5, random_state=random_state), "Decision Tree Regressor"
        if canonical_name == "gradient_boosting":
            return GradientBoostingRegressor(n_estimators=60, max_depth=3, random_state=random_state), "Gradient Boosting Regressor"
        return RandomForestRegressor(n_estimators=40, max_depth=6, random_state=random_state), "Random Forest Regressor"

    if canonical_name == "logistic_regression":
        return LogisticRegression(max_iter=500, random_state=random_state), "Logistic Regression"
    if canonical_name == "svc":
        return SVC(kernel="rbf", probability=True, random_state=random_state), "Support Vector Classifier (SVC)"
    if canonical_name == "naive_bayes":
        return GaussianNB(), "Gaussian Naive Bayes"
    if canonical_name == "decision_tree":
        return DecisionTreeClassifier(max_depth=5, random_state=random_state), "Decision Tree Classifier"
    if canonical_name == "gradient_boosting":
        return GradientBoostingClassifier(n_estimators=60, max_depth=3, random_state=random_state), "Gradient Boosting Classifier"
    return RandomForestClassifier(n_estimators=40, max_depth=6, random_state=random_state), "Random Forest Classifier"


def _build_preprocessor(X: pd.DataFrame) -> ColumnTransformer:
    num_cols = [c for c in X.columns if pd.api.types.is_numeric_dtype(X[c])]
    cat_cols = [c for c in X.columns if c not in num_cols]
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
    return ColumnTransformer(transformers=transformers)


def _split_data(
    df: pd.DataFrame,
    X: pd.DataFrame,
    y: pd.Series,
    test_size: float,
    random_state: int,
    chronological: bool,
    time_column: str | None,
    stratify: bool = False,
):
    if chronological and time_column and time_column in df.columns:
        # Positional order, oldest first; unparseable timestamps go last (never -1 indices)
        times = pd.to_datetime(df[time_column], errors="coerce").reset_index(drop=True)
        order = times.sort_values(kind="mergesort", na_position="last").index.to_numpy()
        X_sorted = X.iloc[order].reset_index(drop=True)
        y_sorted = y.iloc[order].reset_index(drop=True)
        split_idx = max(5, int(len(X_sorted) * (1.0 - test_size)))
        split_idx = min(len(X_sorted) - 2, split_idx)
        return (
            X_sorted.iloc[:split_idx],
            X_sorted.iloc[split_idx:],
            y_sorted.iloc[:split_idx],
            y_sorted.iloc[split_idx:],
        )

    if stratify and _can_stratify(y, test_size):
        try:
            return train_test_split(X, y, test_size=test_size, random_state=random_state, stratify=y)
        except ValueError:
            pass  # fall back to a plain random split
    return train_test_split(X, y, test_size=test_size, random_state=random_state)


def train_model(
    df: pd.DataFrame,
    target_col: str,
    feature_cols: list[str],
    task_type: TaskType,
    model_name: str = "random_forest",
    test_size: float = 0.2,
    random_state: int = 42,
    chronological: bool = False,
    time_column: str | None = None,
) -> MLResult:
    """Build and train an explainable ML pipeline on df."""
    if target_col not in df.columns:
        raise ValueError(f"Target column '{target_col}' not found")

    valid_features = [c for c in feature_cols if c in df.columns and c != target_col]
    if not valid_features:
        raise ValueError("At least one valid feature column must be selected")

    clean_df = df.dropna(subset=[target_col]).copy()
    if len(clean_df) < 10:
        raise ValueError("Dataset has fewer than 10 rows with valid target values")

    kinds = _feature_kinds(clean_df[valid_features])
    X = _sanitize_features(clean_df[valid_features])
    y_raw = clean_df[target_col]

    if task_type == TaskType.REGRESSION:
        y_target = pd.to_numeric(y_raw, errors="coerce").astype("float64")
        mask = y_target.notna()
        clean_df = clean_df[mask]
        X = X[mask]
        y_target = y_target[mask]
        if len(X) < 10:
            raise ValueError(f"Regression target '{target_col}' requires at least 10 numeric rows")
        baseline = DummyRegressor(strategy="mean")
    else:
        y_target = y_raw.astype(str)
        if y_target.nunique() < 2:
            raise ValueError(f"Classification target '{target_col}' must have at least 2 distinct classes")
        baseline = DummyClassifier(strategy="most_frequent")

    X_train, X_test, y_train, y_test = _split_data(
        clean_df, X, y_target, test_size, random_state, chronological, time_column,
        stratify=task_type == TaskType.CLASSIFICATION,
    )

    canonical = _normalize_model_key(model_name, task_type)
    model, display_name = _build_estimator(canonical, task_type, random_state)
    preprocessor = _build_preprocessor(X_train)
    pipeline = Pipeline([("preprocessor", preprocessor), ("model", model)])

    baseline.fit(X_train, y_train)
    pipeline.fit(X_train, y_train)

    y_pred = pipeline.predict(X_test)
    y_train_pred = pipeline.predict(X_train)
    y_base_pred = baseline.predict(X_test)

    metrics: dict[str, float] = {}
    train_metrics: dict[str, float] = {}
    base_metrics: dict[str, float] = {}
    cm = None
    classes = None
    actual_pred_dict = None
    test_samples: list[dict[str, Any]] = []

    if task_type == TaskType.REGRESSION:
        r2 = round(float(r2_score(y_test, y_pred)), 4)
        mae = round(float(mean_absolute_error(y_test, y_pred)), 3)
        rmse = round(float(math.sqrt(mean_squared_error(y_test, y_pred))), 3)
        metrics = {"r2": r2, "mae": mae, "rmse": rmse}

        train_r2 = round(float(r2_score(y_train, y_train_pred)), 4)
        train_mae = round(float(mean_absolute_error(y_train, y_train_pred)), 3)
        train_metrics = {"r2": train_r2, "mae": train_mae}

        base_r2 = round(float(r2_score(y_test, y_base_pred)), 4)
        base_mae = round(float(mean_absolute_error(y_test, y_base_pred)), 3)
        base_rmse = round(float(math.sqrt(mean_squared_error(y_test, y_base_pred))), 3)
        base_metrics = {"r2": base_r2, "mae": base_mae, "rmse": base_rmse}

        if base_mae > 0 and mae < base_mae * 0.95:
            cmp_txt = "which is better than"
        elif base_mae > 0 and mae > base_mae * 1.05:
            cmp_txt = "which is WORSE than"
        else:
            cmp_txt = "which is about the same as"
        takeaway = (
            f"{display_name} explains {max(0, int(r2 * 100))}% of the variance in '{target_col}'. "
            f"Predictions are off by ±{mae:g} units on average, {cmp_txt} "
            f"always guessing the average (error: ±{base_mae:g})."
        )
        verdict = _regression_verdict(r2, mae, base_mae, len(y_test))
        actual_pred_dict = {
            "actual": [round(float(x), 3) for x in y_test.iloc[:150]],
            "predicted": [round(float(x), 3) for x in y_pred[:150]],
        }
        for act, prd in zip(y_test.iloc[:20], y_pred[:20]):
            test_samples.append({
                "actual": round(float(act), 3),
                "predicted": round(float(prd), 3),
                "error": round(float(act - prd), 3),
            })
    else:
        acc = round(float(accuracy_score(y_test, y_pred)), 4)
        p, r, f1_w, _ = precision_recall_fscore_support(y_test, y_pred, average="weighted", zero_division=0)
        f1_m = round(float(f1_score(y_test, y_pred, average="macro", zero_division=0)), 4)
        bal = round(float(balanced_accuracy_score(y_test, y_pred)), 4)
        metrics = {
            "accuracy": acc,
            "balanced_accuracy": bal,
            "precision": round(float(p), 4),
            "recall": round(float(r), 4),
            "f1_macro": f1_m,
        }

        train_acc = round(float(accuracy_score(y_train, y_train_pred)), 4)
        train_metrics = {
            "accuracy": train_acc,
            "f1_macro": round(float(f1_score(y_train, y_train_pred, average="macro", zero_division=0)), 4),
        }

        # Real metrics of the "always predict the most common class" baseline on the same test rows
        base_acc = round(float(accuracy_score(y_test, y_base_pred)), 4)
        bp, br, _, _ = precision_recall_fscore_support(y_test, y_base_pred, average="weighted", zero_division=0)
        base_f1 = round(float(f1_score(y_test, y_base_pred, average="macro", zero_division=0)), 4)
        base_bal = round(float(balanced_accuracy_score(y_test, y_base_pred)), 4)
        base_metrics = {
            "accuracy": base_acc,
            "balanced_accuracy": base_bal,
            "precision": round(float(bp), 4),
            "recall": round(float(br), 4),
            "f1_macro": base_f1,
        }

        classes = sorted(list(set(y_target)))
        verdict = _classification_verdict(f1_m, base_f1, bal, len(classes), len(y_test))
        # Wording follows the verdict so the summary never claims a win the verdict rejects
        if verdict["level"] == "not_useful":
            cmp_txt = "NOT clearly better than"
        elif acc >= base_acc:
            cmp_txt = "beating"
        else:
            cmp_txt = "better balanced than (though less accurate overall than)"
        takeaway = (
            f"{display_name} achieves {round(acc * 100, 1)}% test accuracy (F1 macro: {f1_m:.3f}), "
            f"{cmp_txt} the naive majority baseline "
            f"({round(base_acc * 100, 1)}% accuracy, F1 macro: {base_f1:.3f})."
        )
        cm_arr = sk_cm(y_test, y_pred, labels=classes)
        cm = [[int(val) for val in row] for row in cm_arr]
        for act, prd in zip(y_test.iloc[:20], y_pred[:20]):
            test_samples.append({
                "actual": str(act),
                "predicted": str(prd),
                "error": "Correct" if str(act) == str(prd) else "Mismatch",
            })

    # Fast, bounded permutation importance on up to 400 test samples
    importances: dict[str, float] = {}
    importance_available = True
    try:
        X_imp = X_test.iloc[:400]
        y_imp = y_test.iloc[:400]
        perm = permutation_importance(pipeline, X_imp, y_imp, n_repeats=3, random_state=random_state)
        raw_imp = [max(0.0, float(v)) for v in perm.importances_mean]
        total_imp = sum(raw_imp) or 1.0
        for col, imp in zip(valid_features, raw_imp):
            importances[col] = round((imp / total_imp) * 100, 1)
        importances = dict(sorted(importances.items(), key=lambda kv: kv[1], reverse=True))
    except Exception:
        # Never fabricate equal importances: report that they are unavailable instead.
        importances = {}
        importance_available = False

    top_items = list(importances.items())
    if not importance_available:
        imp_summary = "Feature importance could not be computed for this model, so no drivers are shown."
    elif top_items and top_items[0][1] > 0:
        top_name, top_pct = top_items[0]
        imp_summary = f"'{top_name}' is the strongest driver ({top_pct}% relative importance)"
        if len(top_items) > 1 and top_items[1][1] > 0:
            imp_summary += f", followed by '{top_items[1][0]}' ({top_items[1][1]}%)."
        else:
            imp_summary += "."
    else:
        imp_summary = "No predictor measurably improved predictions on the test set."

    return MLResult(
        task_type=task_type,
        model_name=display_name,
        target_col=target_col,
        features=valid_features,
        metrics=metrics,
        baseline_metrics=base_metrics,
        feature_importances=importances,
        importance_summary=imp_summary,
        plain_language_takeaway=takeaway,
        train_metrics=train_metrics,
        split_info={"train_size": len(X_train), "test_size": len(X_test)},
        confusion_matrix=cm,
        classes=classes,
        actual_vs_predicted=actual_pred_dict,
        test_samples=test_samples,
        trained_pipeline=pipeline,
        verdict=verdict,
        importance_available=importance_available,
        feature_kinds=kinds,
    )


def compare_models(
    df: pd.DataFrame,
    target_col: str,
    feature_cols: list[str],
    task_type: TaskType,
    test_size: float = 0.2,
    random_state: int = 42,
    chronological: bool = False,
    time_column: str | None = None,
) -> list[dict[str, Any]]:
    """Benchmark all 6 algorithms for the task on the exact same split.

    Classification is ranked by macro-F1 (then balanced accuracy), never by raw accuracy,
    because accuracy rewards always predicting the majority class on imbalanced targets.
    """
    valid_features = [c for c in feature_cols if c in df.columns and c != target_col]
    if not valid_features:
        raise ValueError("At least one valid feature column must be selected")

    clean_df = df.dropna(subset=[target_col]).copy()
    if len(clean_df) < 10:
        raise ValueError("At least 10 rows with non-null target values required")

    X = _sanitize_features(clean_df[valid_features])
    if task_type == TaskType.REGRESSION:
        y = pd.to_numeric(clean_df[target_col], errors="coerce").astype("float64")
        mask = y.notna()
        X, y = X[mask], y[mask]
        clean_df = clean_df[mask]
        model_keys = ["linear_regression", "ridge", "svr", "decision_tree", "random_forest", "gradient_boosting"]
    else:
        y = clean_df[target_col].astype(str)
        if y.nunique() < 2:
            raise ValueError("Classification target requires at least 2 distinct classes")
        model_keys = ["logistic_regression", "svc", "naive_bayes", "decision_tree", "random_forest", "gradient_boosting"]

    X_train, X_test, y_train, y_test = _split_data(
        clean_df, X, y, test_size, random_state, chronological, time_column,
        stratify=task_type == TaskType.CLASSIFICATION,
    )
    preprocessor = _build_preprocessor(X_train)
    X_train_proc = preprocessor.fit_transform(X_train)
    X_test_proc = preprocessor.transform(X_test)

    results: list[dict[str, Any]] = []
    for key in model_keys:
        est, display_name = _build_estimator(key, task_type, random_state)
        t0 = time.perf_counter()
        est.fit(X_train_proc, y_train)
        preds = est.predict(X_test_proc)
        elapsed_ms = max(1, int(round((time.perf_counter() - t0) * 1000)))

        if task_type == TaskType.REGRESSION:
            r2 = round(float(r2_score(y_test, preds)), 4)
            mae = round(float(mean_absolute_error(y_test, preds)), 3)
            rmse = round(float(math.sqrt(mean_squared_error(y_test, preds))), 3)
            results.append({
                "id": key,
                "name": display_name,
                "r2": r2,
                "mae": mae,
                "rmse": rmse,
                "training_time_ms": elapsed_ms,
            })
        else:
            acc = round(float(accuracy_score(y_test, preds)), 4)
            p, r, f1, _ = precision_recall_fscore_support(y_test, preds, average="weighted", zero_division=0)
            results.append({
                "id": key,
                "name": display_name,
                "accuracy": acc,
                "balanced_accuracy": round(float(balanced_accuracy_score(y_test, preds)), 4),
                "precision": round(float(p), 4),
                "recall": round(float(r), 4),
                "f1": round(float(f1), 4),
                "f1_macro": round(float(f1_score(y_test, preds, average="macro", zero_division=0)), 4),
                "training_time_ms": elapsed_ms,
            })

    if task_type == TaskType.REGRESSION:
        results.sort(key=lambda row: row["r2"], reverse=True)
    else:
        results.sort(key=lambda row: (row["f1_macro"], row["balanced_accuracy"]), reverse=True)
    return results


def run_clustering(
    df: pd.DataFrame,
    features: list[str],
    k: int = 3,
    random_state: int = 42,
) -> dict[str, Any]:
    """Run standardized K-Means clustering with Elbow Inertia scan and 2D PCA projection."""
    valid = [c for c in features if c in df.columns]
    if len(valid) < 2:
        raise ValueError("Please select at least 2 numeric features for clustering")

    num_df = df[valid].apply(pd.to_numeric, errors="coerce").dropna()
    if len(num_df) < max(6, k):
        raise ValueError(f"Need at least {max(6, k)} complete numeric rows for K={k} clustering")

    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(num_df.values)

    k_clamped = max(2, min(8, int(k), len(num_df) - 1))
    kmeans = KMeans(n_clusters=k_clamped, random_state=random_state, n_init="auto")
    # Cluster ids are 1-based everywhere (points, sizes, profiles) so the UI labels match.
    labels = kmeans.fit_predict(X_scaled) + 1

    pca = PCA(n_components=2)
    coords = pca.fit_transform(X_scaled)
    max_pts = min(600, len(coords))
    if len(coords) > max_pts:
        rng = np.random.default_rng(random_state)
        idx = rng.choice(len(coords), size=max_pts, replace=False)
    else:
        idx = np.arange(len(coords))

    projected = [
        {"x": round(float(coords[i, 0]), 3), "y": round(float(coords[i, 1]), 3), "cluster": int(labels[i])}
        for i in idx
    ]

    cluster_sizes = [int((labels == cid).sum()) for cid in range(1, k_clamped + 1)]
    cluster_profiles = []
    num_with_cluster = num_df.copy()
    num_with_cluster["_cluster"] = labels
    for cid in range(1, k_clamped + 1):
        sub = num_with_cluster[num_with_cluster["_cluster"] == cid]
        means = {col: round(float(sub[col].mean()), 2) for col in valid}
        cluster_profiles.append({"cluster": cid, "size": int(len(sub)), "means": means})

    elbow = []
    max_elbow_k = min(8, len(num_df) - 1)
    for test_k in range(2, max_elbow_k + 1):
        km = KMeans(n_clusters=test_k, random_state=random_state, n_init="auto")
        km.fit(X_scaled)
        elbow.append({"k": test_k, "inertia": round(float(km.inertia_), 2)})

    return {
        "k": k_clamped,
        "inertia": round(float(kmeans.inertia_), 2),
        "explained_variance": [round(float(v) * 100, 1) for v in pca.explained_variance_ratio_],
        "cluster_sizes": cluster_sizes,
        "cluster_profiles": cluster_profiles,
        "projected_points": projected,
        "elbow": elbow,
    }


def predict_single_detailed(result: MLResult, input_data: dict[str, Any]) -> dict[str, Any]:
    """Predict a single record, coercing inputs to training dtypes and reporting missing/invalid fields."""
    if not result.trained_pipeline:
        raise ValueError("Model has not been trained")

    row = {col: input_data.get(col) for col in result.features}
    provided = [c for c, v in row.items() if not _is_missing(v)]
    if not provided:
        raise ValueError(
            "No feature values were provided. Fill in at least one field; "
            "otherwise the prediction would be a pure guess."
        )
    row_df = _prepare_inference_frame(result, pd.DataFrame([row], dtype=object))
    # Fields that were empty or could not be understood (e.g. "abc" for a number/date)
    missing = [c for c in result.features if pd.isna(row_df[c].iloc[0])]
    invalid = [c for c in missing if c in provided]
    pred = result.trained_pipeline.predict(row_df)[0]
    value: Any = round(float(pred), 3) if result.task_type == TaskType.REGRESSION else str(pred)
    return {
        "prediction": value,
        "missing_features": [c for c in missing if c not in invalid],
        "invalid_features": invalid,
        "filled_ratio": round((len(result.features) - len(missing)) / max(1, len(result.features)), 3),
    }


def predict_single(result: MLResult, input_data: dict[str, Any]) -> Any:
    """Predict target value for a single input record."""
    return predict_single_detailed(result, input_data)["prediction"]


def predict_batch(result: MLResult, new_df: pd.DataFrame) -> pd.DataFrame:
    """Score a full DataFrame and add 'predicted_<target>' column."""
    if not result.trained_pipeline:
        raise ValueError("Model has not been trained")

    missing = [f for f in result.features if f not in new_df.columns]
    if missing:
        raise ValueError(f"Uploaded file is missing required feature columns: {missing}")

    scored = new_df.copy()
    X_batch = _prepare_inference_frame(result, scored)
    pred = result.trained_pipeline.predict(X_batch)
    scored[f"predicted_{result.target_col}"] = pred
    return scored
