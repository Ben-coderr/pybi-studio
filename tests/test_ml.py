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


# ---------------------------------------------------------------------------
# Methodology / honesty regression tests
# ---------------------------------------------------------------------------
from core.ml import compare_models, predict_single_detailed, run_clustering  # noqa: E402


@pytest.fixture
def df_imbalanced():
    """250 rows, 10 minority rows (4%) that are learnable from 'signal'."""
    rng = np.random.default_rng(0)
    n = 250
    label = np.array(["ok"] * 240 + ["fail"] * 10)
    signal = np.where(label == "fail", rng.normal(5, 0.5, n), rng.normal(0, 1, n))
    return pd.DataFrame({"signal": signal, "noise": rng.normal(0, 1, n), "label": label})


def test_classification_split_is_stratified(df_imbalanced):
    for seed in range(30):
        res = train_model(
            df_imbalanced, "label", ["signal", "noise"], TaskType.CLASSIFICATION,
            model_name="logistic_regression", random_state=seed,
        )
        fail_idx = res.classes.index("fail")
        # minority class present in the test set on every seed (10 * 0.2 = 2 rows)
        assert sum(res.confusion_matrix[fail_idx]) == 2


def test_baseline_metrics_are_real(df_imbalanced):
    res = train_model(df_imbalanced, "label", ["signal", "noise"], TaskType.CLASSIFICATION, model_name="logistic_regression")
    base = res.baseline_metrics
    # majority guess on 48 ok / 2 fail: f1_macro = (0 + 2*0.96/1.96)/2 ~ 0.49
    assert base["f1_macro"] > 0.4
    assert base["accuracy"] == pytest.approx(0.96, abs=1e-3)
    assert base["precision"] != base["accuracy"]
    assert base["balanced_accuracy"] == pytest.approx(0.5)
    assert res.verdict["level"] in ("useful", "weak")


def test_verdict_not_useful_on_noise_target():
    rng = np.random.default_rng(1)
    n = 300
    df = pd.DataFrame({"a": rng.normal(size=n), "b": rng.normal(size=n), "y": rng.normal(size=n)})
    res = train_model(df, "y", ["a", "b"], TaskType.REGRESSION, model_name="random_forest")
    assert res.verdict["level"] == "not_useful"
    assert "average" in res.verdict["message"]

    df["cls"] = rng.choice(["x", "y"], n)
    res_c = train_model(df, "cls", ["a", "b"], TaskType.CLASSIFICATION, model_name="random_forest")
    assert res_c.verdict["level"] == "not_useful"
    assert "beating" not in res_c.plain_language_takeaway


def test_verdict_useful_on_real_signal(df_ml):
    res = train_model(df_ml, "exam_score", ["study_hours", "attendance"], TaskType.REGRESSION, model_name="linear_regression")
    assert res.verdict["level"] == "useful"
    assert res.importance_available is True


def test_compare_ranks_classification_by_macro_f1(df_imbalanced):
    rows = compare_models(df_imbalanced, "label", ["signal", "noise"], TaskType.CLASSIFICATION)
    f1s = [r["f1_macro"] for r in rows]
    assert f1s == sorted(f1s, reverse=True)
    assert all("balanced_accuracy" in r for r in rows)


def test_compare_respects_chronological_split():
    n = 100
    df = pd.DataFrame({
        "when": pd.date_range("2024-01-01", periods=n, freq="D")[::-1],
        "x": np.arange(n, dtype=float),
        "y": np.arange(n, dtype=float) * 2.0,
    })
    rows = compare_models(df, "y", ["x"], TaskType.REGRESSION, chronological=True, time_column="when")
    assert len(rows) == 6


def test_cluster_labels_consistent_with_profiles(df_ml):
    res = run_clustering(df_ml, ["study_hours", "attendance", "exam_score"], k=3)
    point_ids = {p["cluster"] for p in res["projected_points"]}
    profile_ids = {p["cluster"] for p in res["cluster_profiles"]}
    assert point_ids == profile_ids == {1, 2, 3}
    assert [p["size"] for p in res["cluster_profiles"]] == res["cluster_sizes"]


def test_importance_failure_is_flagged(df_ml, monkeypatch):
    import core.ml as ml_mod

    def boom(*a, **k):
        raise RuntimeError("fail")

    monkeypatch.setattr(ml_mod, "permutation_importance", boom)
    res = train_model(df_ml, "exam_score", ["study_hours", "attendance"], TaskType.REGRESSION)
    assert res.importance_available is False
    assert res.feature_importances == {}
    assert "could not be computed" in res.importance_summary


def test_what_if_with_date_feature():
    rng = np.random.default_rng(3)
    n = 120
    dates = pd.date_range("2023-01-01", periods=n, freq="D")
    df = pd.DataFrame({
        "day": dates,
        "flag": rng.choice([True, False], n),
        "units": np.arange(n, dtype=float) * 3 + rng.normal(0, 1, n),
    })
    res = train_model(df, "units", ["day", "flag"], TaskType.REGRESSION, model_name="linear_regression")
    out = predict_single_detailed(res, {"day": "2023-03-15", "flag": "true"})
    assert isinstance(out["prediction"], float)
    assert out["missing_features"] == [] and out["invalid_features"] == []
    # later date -> higher prediction on a rising trend
    later = predict_single(res, {"day": "2023-04-20", "flag": "false"})
    assert later > out["prediction"]
    # unparseable date is reported, not silently guessed
    bad = predict_single_detailed(res, {"day": "not a date", "flag": "true"})
    assert bad["invalid_features"] == ["day"]
    # all-empty input is refused
    with pytest.raises(ValueError):
        predict_single(res, {"day": None, "flag": ""})
    # batch scoring with string dates works too
    scored = predict_batch(res, pd.DataFrame({"day": ["2023-02-01", "2023-02-02"], "flag": ["true", "false"]}))
    assert "predicted_units" in scored.columns
