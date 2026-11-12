"""Unit tests for core/ml.py."""
import numpy as np
import pandas as pd
import pytest

from core.ml import (
    TaskType,
    detect_task,
    predict_batch,
    predict_single,
    recommend_features,
    train_model,
)
from core.profiler import ColumnProfile, SemType


@pytest.fixture
def df_ml():
    np.random.seed(42)
    n = 100
    study_hours = np.random.uniform(1.0, 10.0, n)
    attendance = np.random.uniform(50.0, 100.0, n)
    school = np.random.choice(["Alpha", "Beta", "Gamma"], n)
    # Target regression: exam_score
    exam_score = 30.0 + 5.0 * study_hours + 0.2 * attendance + np.random.normal(0, 2, n)
    # Target classification: pass_fail
    passed = ["Pass" if s >= 60 else "Fail" for s in exam_score]

    return pd.DataFrame({
        "id": range(1, n + 1),
        "study_hours": study_hours,
        "attendance": attendance,
        "school": school,
        "exam_score": exam_score,
        "passed": passed,
    })


def test_detect_task(df_ml):
    assert detect_task("exam_score", df_ml) == TaskType.REGRESSION
    assert detect_task("passed", df_ml) == TaskType.CLASSIFICATION
    assert detect_task("school", df_ml, SemType.CATEGORICAL) == TaskType.CLASSIFICATION


def test_recommend_features(df_ml):
    features = recommend_features("exam_score", df_ml)
    assert "exam_score" not in features
    assert "id" not in features
    assert "study_hours" in features
    assert "attendance" in features
    assert "school" in features


def test_train_regression(df_ml):
    result = train_model(
        df=df_ml,
        target_col="exam_score",
        feature_cols=["study_hours", "attendance", "school"],
        task_type=TaskType.REGRESSION,
        model_name="linear_regression",
    )
    assert result.metrics["r2"] > 0.7
    assert result.metrics["mae"] < 5.0
    assert "study_hours" in result.feature_importances
    assert len(result.plain_language_takeaway) > 0

    # Test single-row predict
    pred_single = predict_single(result, {"study_hours": 8.0, "attendance": 90.0, "school": "Alpha"})
    assert isinstance(pred_single, float)
    assert pred_single > 60.0

    # Test batch predict
    scored = predict_batch(result, df_ml.head(5))
    assert "predicted_exam_score" in scored.columns


def test_train_classification(df_ml):
    result = train_model(
        df=df_ml,
        target_col="passed",
        feature_cols=["study_hours", "attendance"],
        task_type=TaskType.CLASSIFICATION,
        model_name="random_forest",
    )
    assert result.metrics["accuracy"] > 0.7
    assert result.confusion_matrix is not None
    assert len(result.classes) == 2

    # Single predict
    pred_cat = predict_single(result, {"study_hours": 2.0, "attendance": 55.0})
    assert pred_cat in ("Pass", "Fail")
