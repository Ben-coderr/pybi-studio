"""Loader: the app must read real-world files without the user knowing their format details."""
import io
import json

import pandas as pd
import pytest

from core.loader import LoaderError, detect_separator, load_file


def test_plain_csv():
    df, report = load_file(b"a,b\n1,x\n2,y\n", "f.csv")
    assert df.shape == (2, 2) and report.separator == "," and report.encoding == "utf-8"


def test_european_csv_semicolon_and_decimal_comma():
    raw = "ville;prix;quantité\nOran;1,5;3\nAlger;2,25;4\n".encode("utf-8")
    df, report = load_file(raw, "f.csv")
    assert report.separator == ";" and report.decimal == ","
    assert df["prix"].tolist() == [1.5, 2.25]


def test_latin1_encoding():
    raw = "nom,ville\nAndré,Médéa\n".encode("latin-1")
    df, report = load_file(raw, "f.csv")
    assert report.encoding in ("cp1252", "latin-1")
    assert df.loc[0, "nom"] == "André"


def test_utf8_bom_is_removed_from_first_column_name():
    df, report = load_file("﻿id,v\n1,2\n".encode("utf-8"), "f.csv")
    assert report.encoding == "utf-8-sig" and list(df.columns) == ["id", "v"]


def test_tab_separated():
    df, report = load_file(b"a\tb\n1\t2\n", "f.tsv")
    assert report.separator == "\t" and df.shape == (1, 2)


def test_separator_detection_prefers_header_evidence():
    assert detect_separator("a;b;c\n1,5;2,5;3\n4,1;5,2;6\n") == ";"


def test_empty_cells_are_missing_but_none_is_a_value():
    df, _ = load_file(b"edu,score\nNone,1\n,2\nPhD,\n", "f.csv")
    assert df["edu"].tolist()[0] == "None"
    assert df["edu"].isna().sum() == 1 and df["score"].isna().sum() == 1
    assert pd.api.types.is_numeric_dtype(df["score"])


def test_custom_missing_markers():
    df, _ = load_file(b"a,b\n1,x\n-999,y\n3,z\n", "f.csv", na_values=["-999"])
    assert df["a"].isna().sum() == 1 and len(df) == 3


def test_duplicate_and_blank_column_names_are_fixed():
    df, report = load_file(b"x,x, \n1,2,3\n", "f.csv")
    assert list(df.columns) == ["x", "x_2", "column_3"]
    assert any(key == "load.warn.renamed_columns" for key, _ in report.warnings)


def test_empty_rows_and_columns_dropped_with_warning():
    df, report = load_file(b"a,b,c\n1,2,\n,,\n3,4,\n", "f.csv")
    assert df.shape == (2, 2)
    assert {k for k, _ in report.warnings} >= {"load.warn.empty_rows", "load.warn.empty_cols"}


def test_json_records_nested_and_wrapped():
    payload = {"data": [{"id": 1, "geo": {"city": "Oran"}}, {"id": 2, "geo": {"city": "Alger"}}]}
    df, _ = load_file(json.dumps(payload).encode(), "f.json")
    assert list(df.columns) == ["id", "geo.city"] and len(df) == 2


def test_json_lines():
    df, _ = load_file(b'{"a": 1}\n{"a": 2}\n', "f.jsonl")
    assert df["a"].tolist() == [1, 2]


def test_excel_sheet_selection():
    buf = io.BytesIO()
    with pd.ExcelWriter(buf) as writer:
        pd.DataFrame({"a": [1]}).to_excel(writer, sheet_name="First", index=False)
        pd.DataFrame({"b": [2, 3]}).to_excel(writer, sheet_name="Second", index=False)
    df, report = load_file(buf.getvalue(), "f.xlsx", sheet="Second")
    assert report.sheet == "Second" and df["b"].tolist() == [2, 3]


def test_parquet_roundtrip():
    buf = io.BytesIO()
    pd.DataFrame({"a": [1, 2], "b": ["x", "y"]}).to_parquet(buf)
    df, _ = load_file(buf.getvalue(), "f.parquet")
    assert df.shape == (2, 2)


@pytest.mark.parametrize("raw,name,key", [(b"a,b", "f.pdf", "load.error.unsupported"), (b"", "f.csv", "load.error.empty")])
def test_errors_carry_translation_keys(raw, name, key):
    with pytest.raises(LoaderError) as exc:
        load_file(raw, name)
    assert exc.value.key == key
