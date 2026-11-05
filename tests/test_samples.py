"""The shipped sample datasets exist and contain the intended quality issues."""
from pathlib import Path

import pandas as pd
import pytest

SAMPLE_DIR = Path(__file__).resolve().parent.parent / "sample_data"


@pytest.mark.parametrize("name", ["sales", "students", "sensors"])
def test_sample_loads_and_has_missing_values(name):
    df = pd.read_csv(SAMPLE_DIR / f"{name}.csv")
    assert len(df) > 500
    assert df.isna().any().any(), "samples must contain missing values for the Quality page"


def test_sales_has_duplicates():
    df = pd.read_csv(SAMPLE_DIR / "sales.csv")
    assert df.duplicated().sum() > 0
