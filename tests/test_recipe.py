"""Unit tests for core/transforms.py and core/recipe.py."""
import json
import numpy as np
import pandas as pd
import pytest

from core.recipe import Recipe, Step
from core.transforms import (
    TransformError,
    bin_column,
    cap_outliers,
    cast_type,
    derive_column,
    drop_columns,
    drop_duplicates,
    drop_na,
    extract_date_parts,
    fill_na,
    filter_rows,
    rename_column,
)


@pytest.fixture
def sample_df():
    return pd.DataFrame({
        "id": [1, 2, 3, 4, 5, 5],
        "category": ["A", "B", "A", None, "B", "B"],
        "price": [10.0, 20.0, 15.0, 30.0, 100.0, 100.0],
        "quantity": [1, 2, 3, 4, 5, 5],
        "date": ["2024-01-15", "2024-02-20", "2024-03-25", "2024-04-10", "2024-05-01", "2024-05-01"],
    })


def test_drop_and_fill_na(sample_df):
    # drop_na
    dropped = drop_na(sample_df, columns=["category"])
    assert len(dropped) == 5

    # fill_na mean
    filled_mean = fill_na(sample_df, "price", strategy="mean")
    assert filled_mean["price"].isna().sum() == 0

    # fill_na mode
    filled_mode = fill_na(sample_df, "category", strategy="mode")
    assert filled_mode["category"].isna().sum() == 0
    assert filled_mode.loc[3, "category"] in ("A", "B")

    # fill_na constant
    filled_const = fill_na(sample_df, "category", strategy="constant", value="Unknown")
    assert filled_const.loc[3, "category"] == "Unknown"


def test_drop_duplicates(sample_df):
    deduped = drop_duplicates(sample_df)
    assert len(deduped) == 5  # row 5 was duplicate


def test_column_ops(sample_df):
    renamed = rename_column(sample_df, "price", "unit_price")
    assert "unit_price" in renamed.columns
    assert "price" not in renamed.columns

    dropped = drop_columns(sample_df, ["id", "category"])
    assert "id" not in dropped.columns
    assert "category" not in dropped.columns


def test_cast_type(sample_df):
    casted = cast_type(sample_df, "id", "numeric")
    assert pd.api.types.is_numeric_dtype(casted["id"])

    casted_dt = cast_type(sample_df, "date", "datetime")
    assert pd.api.types.is_datetime64_any_dtype(casted_dt["date"])


def test_filter_rows(sample_df):
    filtered_gt = filter_rows(sample_df, "price", ">", 25.0)
    assert len(filtered_gt) == 3  # 30, 100, 100

    filtered_eq = filter_rows(sample_df, "category", "==", "A")
    assert len(filtered_eq) == 2

    filtered_in = filter_rows(sample_df, "category", "in", ["B"])
    assert len(filtered_in) == 3


def test_outliers_and_derived_and_bins(sample_df):
    # cap_outliers
    capped = cap_outliers(sample_df, "price", lower=10.0, upper=50.0)
    assert capped["price"].max() == 50.0

    # derive_column
    derived = derive_column(sample_df, "total", "price * quantity")
    assert "total" in derived.columns
    assert derived.loc[0, "total"] == 10.0

    # unsafe formula rejected
    with pytest.raises(TransformError):
        derive_column(sample_df, "hack", "__import__('os').system('ls')")

    # bin_column
    binned = bin_column(sample_df, "price", "price_bin", n_bins=2)
    assert "price_bin" in binned.columns


def test_extract_date_parts(sample_df):
    extracted = extract_date_parts(sample_df, "date", ["year", "month", "dayofweek"])
    assert "date_year" in extracted.columns
    assert "date_month" in extracted.columns
    assert "date_weekday" in extracted.columns


def test_recipe_lifecycle(sample_df):
    recipe = Recipe()
    s1 = recipe.add_step("drop_duplicates", {})
    s2 = recipe.add_step("fill_na", {"column": "category", "strategy": "constant", "value": "Missing"})
    s3 = recipe.add_step("derive_column", {"new_column": "revenue", "formula": "price * quantity"})

    assert len(recipe) == 3

    # Apply
    out_df, results = recipe.apply(sample_df)
    assert len(out_df) == 5
    assert "revenue" in out_df.columns
    assert all(r.success for r in results)
    assert results[0].rows_before == 6
    assert results[0].rows_after == 5

    # Move step up
    assert recipe.move_step(s2.id, -1) is True
    assert recipe.steps[0].id == s2.id

    # Toggle disable
    recipe.toggle_step(s2.id, False)
    assert recipe.steps[0].enabled is False

    # Undo
    popped = recipe.undo()
    assert popped.id == s3.id
    assert len(recipe) == 2

    # Validation
    valid, issues = recipe.validate(sample_df)
    assert valid is True

    # JSON export & import
    as_json = recipe.to_json()
    reloaded = Recipe.from_json(as_json)
    assert len(reloaded) == len(recipe)
    assert reloaded.steps[0].op == recipe.steps[0].op
