"""Load a user file (CSV, Excel, JSON, Parquet) into a pandas DataFrame.

The goal is "it just works" for a non-programmer: we detect the encoding, the
separator and the decimal mark ourselves, and we report what we detected so the
user can override it if we guessed wrong.

Everything here works on raw bytes (what Streamlit's file uploader gives us), so
it is independent of the UI and easy to unit-test.
"""
from __future__ import annotations

import io
import json
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

import pandas as pd

# file extension -> format family
SUPPORTED_EXTENSIONS: dict[str, str] = {
    ".csv": "csv",
    ".txt": "csv",
    ".tsv": "csv",
    ".xlsx": "excel",
    ".xlsm": "excel",
    ".json": "json",
    ".jsonl": "json",
    ".parquet": "parquet",
}

# Strings treated as "missing". Deliberately NOT pandas' default list, which also
# contains "None" (a real category, e.g. "no diploma") and "NA" variants we keep
# explicit. The empty string is always missing.
DEFAULT_NA_VALUES: list[str] = ["NA", "N/A", "n/a", "#N/A", "NaN", "nan", "NULL", "null", "-", "?"]

# Tried in order. latin-1 can decode any byte sequence, so it is the last resort.
ENCODINGS: list[str] = ["utf-8", "cp1252", "latin-1"]
UTF8_BOM = b"\xef\xbb\xbf"  # marker some tools (e.g. Excel) put at the start of UTF-8 files
CANDIDATE_SEPARATORS: list[str] = [",", ";", "\t", "|"]


class LoaderError(ValueError):
    """Error with an i18n key so the UI can show a translated message."""

    def __init__(self, key: str, **params):
        super().__init__(key)
        self.key = key
        self.params = params


@dataclass
class LoadReport:
    """What the loader detected — shown to the user for transparency."""

    file_name: str
    file_format: str
    n_rows: int = 0
    n_cols: int = 0
    encoding: str | None = None
    separator: str | None = None
    decimal: str | None = None
    sheet: str | None = None
    # (i18n key, params) pairs, e.g. ("load.warn.renamed_columns", {"n": 2})
    warnings: list[tuple[str, dict]] = field(default_factory=list)


# --------------------------------------------------------------------------- #
# Detection helpers
# --------------------------------------------------------------------------- #
def detect_format(file_name: str) -> str:
    ext = Path(file_name).suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise LoaderError("load.error.unsupported", ext=ext or "?")
    return SUPPORTED_EXTENSIONS[ext]


def detect_encoding(raw: bytes) -> str:
    """Return the first encoding that decodes the whole file without error."""
    if raw.startswith(UTF8_BOM):
        return "utf-8-sig"  # decoding with -sig removes the marker from the first column name
    for encoding in ENCODINGS:
        try:
            raw.decode(encoding)
            return encoding
        except UnicodeDecodeError:
            continue
    return "latin-1"  # unreachable in practice: latin-1 accepts every byte


def detect_separator(text: str) -> str:
    """Guess the column separator from the first lines of a text file.

    For each candidate we count its occurrences per line. A real separator
    (1) appears in the header line and (2) appears the same number of times on
    almost every line. Among candidates that pass, the one producing the most
    columns wins. Example: in "a;b\\n1,5;2,3" the comma is consistent too, but
    it is absent from the header, so ";" wins.
    """
    lines = [line for line in text.splitlines()[:50] if line.strip()]
    if not lines:
        return ","
    best_sep, best_score = ",", (False, 0.0, 0)
    for sep in CANDIDATE_SEPARATORS:
        counts = [line.count(sep) for line in lines]
        mode, _ = Counter(counts).most_common(1)[0]
        if mode == 0:
            continue
        consistency = counts.count(mode) / len(counts)
        score = (counts[0] > 0, round(consistency, 1), mode)
        if score > best_score:
            best_sep, best_score = sep, score
    return best_sep


def _count_numeric_columns(df: pd.DataFrame) -> int:
    return sum(pd.api.types.is_numeric_dtype(df[c]) for c in df.columns)


def clean_column_names(df: pd.DataFrame) -> tuple[pd.DataFrame, int]:
    """Strip spaces, name unnamed columns and make duplicate names unique.

    Returns the DataFrame and how many names were changed.
    """
    new_names: list[str] = []
    seen: Counter = Counter()
    originals = {str(c).strip() for c in df.columns}
    for i, col in enumerate(df.columns):
        name = str(col).strip()
        if not name or name.startswith("Unnamed:"):
            name = f"column_{i + 1}"
        # pandas' CSV reader already renames a duplicate "x" to "x.1": undo that
        # so duplicates are handled (and reported) the same way for every format.
        base, dot, suffix = name.rpartition(".")
        if dot and suffix.isdigit() and base in originals:
            name = base
        seen[name] += 1
        if seen[name] > 1:
            name = f"{name}_{seen[name]}"
        new_names.append(name)
    changed = sum(str(a) != b for a, b in zip(df.columns, new_names))
    df = df.copy()
    df.columns = new_names
    return df, changed


# --------------------------------------------------------------------------- #
# Format-specific readers
# --------------------------------------------------------------------------- #
def _read_csv(raw: bytes, report: LoadReport, separator: str | None, encoding: str | None, na_values: list[str]) -> pd.DataFrame:
    report.encoding = encoding or detect_encoding(raw)
    text = raw.decode(report.encoding)
    report.separator = separator or detect_separator(text)

    def read(decimal: str) -> pd.DataFrame:
        return pd.read_csv(
            io.StringIO(text),
            sep=report.separator,
            decimal=decimal,
            keep_default_na=False,
            na_values=na_values,
            skipinitialspace=True,
        )

    try:
        df = read(".")
        report.decimal = "."
        # With ";" or tab separators, a comma decimal mark ("3,5") is common
        # (French/European exports). Keep whichever reading gives more numbers.
        if report.separator != ",":
            df_comma = read(",")
            if _count_numeric_columns(df_comma) > _count_numeric_columns(df):
                df, report.decimal = df_comma, ","
    except pd.errors.ParserError as exc:
        raise LoaderError("load.error.parse", detail=str(exc).splitlines()[0]) from exc
    return df


def list_excel_sheets(raw: bytes) -> list[str]:
    return pd.ExcelFile(io.BytesIO(raw)).sheet_names


def _read_excel(raw: bytes, report: LoadReport, sheet: str | None, na_values: list[str]) -> pd.DataFrame:
    sheets = list_excel_sheets(raw)
    report.sheet = sheet if sheet in sheets else sheets[0]
    return pd.read_excel(io.BytesIO(raw), sheet_name=report.sheet, keep_default_na=False, na_values=na_values)


def _read_json(raw: bytes, report: LoadReport) -> pd.DataFrame:
    report.encoding = detect_encoding(raw)
    text = raw.decode(report.encoding)
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        # Maybe JSON Lines: one object per line
        try:
            return pd.read_json(io.StringIO(text), lines=True)
        except ValueError as exc:
            raise LoaderError("load.error.parse", detail=str(exc)) from exc

    if isinstance(data, dict):
        # {"data": [ {...}, {...} ]}  -> use the first list of records found
        records = next((v for v in data.values() if isinstance(v, list) and v and isinstance(v[0], dict)), None)
        if records is not None:
            data = records
        elif all(isinstance(v, list) for v in data.values()):
            return pd.DataFrame(data)  # {"col": [values...]}
        else:
            data = [data]  # a single record
    if not isinstance(data, list):
        raise LoaderError("load.error.json_shape")
    # json_normalize flattens nested objects: {"a": {"b": 1}} -> column "a.b"
    return pd.json_normalize(data)


# --------------------------------------------------------------------------- #
# Public entry point
# --------------------------------------------------------------------------- #
def load_file(
    raw: bytes,
    file_name: str,
    *,
    separator: str | None = None,
    encoding: str | None = None,
    sheet: str | None = None,
    na_values: list[str] | None = None,
) -> tuple[pd.DataFrame, LoadReport]:
    """Read any supported file. None for an option means "detect automatically"."""
    if not raw:
        raise LoaderError("load.error.empty")
    na_values = DEFAULT_NA_VALUES if na_values is None else na_values
    # keep_default_na=False also disables "empty cell = missing", so add it back explicitly
    na_values = ["", *na_values]
    report = LoadReport(file_name=file_name, file_format=detect_format(file_name))

    if report.file_format == "csv":
        df = _read_csv(raw, report, separator, encoding, na_values)
    elif report.file_format == "excel":
        df = _read_excel(raw, report, sheet, na_values)
    elif report.file_format == "json":
        df = _read_json(raw, report)
    else:  # parquet
        df = pd.read_parquet(io.BytesIO(raw))

    # Remove rows/columns that are completely empty (typical in Excel exports)
    before_rows, before_cols = df.shape
    df = df.dropna(how="all").dropna(axis=1, how="all").reset_index(drop=True)
    if df.empty:
        raise LoaderError("load.error.no_data")
    if df.shape[0] < before_rows:
        report.warnings.append(("load.warn.empty_rows", {"n": before_rows - df.shape[0]}))
    if df.shape[1] < before_cols:
        report.warnings.append(("load.warn.empty_cols", {"n": before_cols - df.shape[1]}))

    df, renamed = clean_column_names(df)
    if renamed:
        report.warnings.append(("load.warn.renamed_columns", {"n": renamed}))
    if df.shape[1] == 1 and report.file_format == "csv":
        report.warnings.append(("load.warn.single_column", {}))

    report.n_rows, report.n_cols = df.shape
    return df, report
