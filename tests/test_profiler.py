"""Profiler: semantic type detection and conversion."""
from pathlib import Path

import pandas as pd
import pytest

from core.loader import load_file
from core.profiler import SemType, apply_types, infer_semantic_type, profile_dataframe, to_numeric_like

SAMPLE_DIR = Path(__file__).resolve().parent.parent / "sample_data"


def sem(values, name="col"):
    return infer_semantic_type(pd.Series(values, name=name))[0]


@pytest.mark.parametrize(
    "values,expected",
    [
        ([1.5, 2.0, 3.25], SemType.NUMERIC),
        (["1,5", "2,0", "3"], SemType.NUMERIC),  # decimal comma stored as text
        (["Yes", "no", "yes", "No"], SemType.BOOLEAN),  # inconsistent case
        ([0, 1, 1, 0], SemType.BOOLEAN),
        (["oui", "non"], SemType.BOOLEAN),
        (["2024-01-05", "2024-02-10"], SemType.DATETIME),
        (["05/01/2024", "28/02/2024"], SemType.DATETIME),
        (["red", "blue", "red", "green"] * 10, SemType.CATEGORICAL),
        (["word " * 20 + str(i) for i in range(30)], SemType.TEXT),
        ([None, None], SemType.TEXT),
    ],
)
def test_detection_rules(values, expected):
    assert sem(values) == expected


def test_id_detection_by_name_and_uniqueness():
    assert sem(list(range(100)), name="customer_id") == SemType.ID
    assert sem(list(range(100)), name="amount") == SemType.NUMERIC  # numbers without an id-like name
    assert sem([f"ORD-{i}" for i in range(100)]) == SemType.ID  # all-unique short codes


def test_low_cardinality_id_name_is_categorical():
    # "machine_id" with 4 values is a grouping category, not a row identifier
    assert sem(["M-01", "M-02", "M-03", "M-04"] * 25, name="machine_id") == SemType.CATEGORICAL


def test_numeric_like_parsing():
    out = to_numeric_like(pd.Series(["1 200,5", "12%", "1,200.50", "abc"]))
    assert out.tolist()[:3] == [1200.5, 12.0, 1200.5] and pd.isna(out.iloc[3])


def test_apply_types_reports_conversion_failures():
    df = pd.DataFrame({"x": ["1", "2", "oops"], "d": ["2024-01-01", "bad", "2024-03-01"], "b": ["yes", "no", "maybe"]})
    typed, failures = apply_types(df, {"x": "numeric", "d": "datetime", "b": "boolean"}, {"d": "%Y-%m-%d"})
    assert failures == {"x": 1, "d": 1, "b": 1}
    assert pd.api.types.is_numeric_dtype(typed["x"]) and pd.api.types.is_datetime64_any_dtype(typed["d"])


def test_apply_types_categorical_from_float_has_no_decimal_suffix():
    typed, _ = apply_types(pd.DataFrame({"zip": [31000.0, 16000.0, None]}), {"zip": "categorical"})
    assert typed["zip"].tolist()[:2] == ["31000", "16000"]


EXPECTED = {
    "sales": {"order_id": "id", "order_date": "datetime", "region": "categorical", "revenue": "numeric", "customer_satisfaction": "numeric"},
    "students": {"student_id": "id", "internet_access": "boolean", "passed": "boolean", "sleep_hours": "numeric", "parental_education": "categorical"},
    "sensors": {"timestamp": "datetime", "machine_id": "categorical", "temperature_c": "numeric", "failure": "boolean"},
}


@pytest.mark.parametrize("name", EXPECTED)
def test_samples_are_typed_correctly_without_conversion_loss(name):
    df, _ = load_file((SAMPLE_DIR / f"{name}.csv").read_bytes(), f"{name}.csv")
    profiles = profile_dataframe(df)
    types = {p.name: p.sem_type.value for p in profiles}
    for col, expected in EXPECTED[name].items():
        assert types[col] == expected, col
    _, failures = apply_types(df, types, {p.name: p.date_format for p in profiles})
    assert failures == {}
