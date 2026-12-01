"""Load and export tabular datasets across CSV, Excel, JSON, Parquet, and SQLite.

Pure Python logic (no web framework dependencies) designed for non-programmers:
auto-detects encoding, delimiter, decimal mark, Excel sheets, and SQLite tables.
"""
from __future__ import annotations

import io
import json
import os
import re
import sqlite3
import tempfile
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

import pandas as pd

SUPPORTED_EXTENSIONS: dict[str, str] = {
    ".csv": "csv",
    ".txt": "csv",
    ".tsv": "csv",
    ".xlsx": "excel",
    ".xls": "excel",
    ".xlsm": "excel",
    ".json": "json",
    ".jsonl": "json",
    ".parquet": "parquet",
    ".db": "sqlite",
    ".sqlite": "sqlite",
    ".sqlite3": "sqlite",
}

# Strings treated as missing. Deliberately omits "None" (which can be a valid label).
DEFAULT_NA_VALUES: list[str] = ["NA", "N/A", "n/a", "#N/A", "NaN", "nan", "NULL", "null", "-", "?"]
ENCODINGS: list[str] = ["utf-8", "cp1252", "latin-1"]
UTF8_BOM = b"\xef\xbb\xbf"
CANDIDATE_SEPARATORS: list[str] = [",", ";", "\t", "|"]

_FORBIDDEN_SQL = re.compile(
    r"\b(insert|update|delete|drop|alter|create|replace|attach|detach|pragma|vacuum|reindex)\b",
    re.IGNORECASE,
)


class LoaderError(ValueError):
    """Error carrying an i18n key and optional message formatting params."""

    def __init__(self, key: str, **params):
        super().__init__(key)
        self.key = key
        self.params = params


@dataclass
class LoadReport:
    """Metadata detected during file loading — surfaced to the user for transparency."""

    file_name: str
    file_format: str
    n_rows: int = 0
    n_cols: int = 0
    encoding: str | None = None
    separator: str | None = None
    decimal: str | None = None
    sheet: str | None = None
    sheets: list[str] = field(default_factory=list)
    sqlite_table: str | None = None
    tables: list[str] = field(default_factory=list)
    warnings: list[tuple[str, dict]] = field(default_factory=list)


def detect_format(file_name: str) -> str:
    ext = Path(file_name).suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise LoaderError("load.error.unsupported", ext=ext or "?")
    return SUPPORTED_EXTENSIONS[ext]


def detect_encoding(raw: bytes) -> str:
    """Return the first encoding that decodes the full file without error."""
    if raw.startswith(UTF8_BOM):
        return "utf-8-sig"
    for encoding in ENCODINGS:
        try:
            raw.decode(encoding)
            return encoding
        except UnicodeDecodeError:
            continue
    return "latin-1"


def detect_separator(text: str) -> str:
    """Guess the column separator from the first lines of a text file."""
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
    """Strip whitespace, name unnamed columns, and deduplicate column headers."""
    new_names: list[str] = []
    seen: Counter = Counter()
    originals = {str(c).strip() for c in df.columns}
    for i, col in enumerate(df.columns):
        name = str(col).strip()
        if not name or name.startswith("Unnamed:"):
            name = f"column_{i + 1}"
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


def _read_csv(
    raw: bytes,
    report: LoadReport,
    separator: str | None,
    encoding: str | None,
    na_values: list[str],
) -> pd.DataFrame:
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
    report.sheets = sheets
    report.sheet = sheet if sheet in sheets else sheets[0]
    return pd.read_excel(io.BytesIO(raw), sheet_name=report.sheet, keep_default_na=False, na_values=na_values)


def _read_json(raw: bytes, report: LoadReport) -> pd.DataFrame:
    report.encoding = detect_encoding(raw)
    text = raw.decode(report.encoding)
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        try:
            return pd.read_json(io.StringIO(text), lines=True)
        except ValueError as exc:
            raise LoaderError("load.error.parse", detail=str(exc)) from exc

    if isinstance(data, dict):
        records = next((v for v in data.values() if isinstance(v, list) and v and isinstance(v[0], dict)), None)
        if records is not None:
            data = records
        elif all(isinstance(v, list) for v in data.values()):
            return pd.DataFrame(data)
        else:
            data = [data]
    if not isinstance(data, list):
        raise LoaderError("load.error.json_shape")
    return pd.json_normalize(data)


def _sqlite_bytes_to_temp(raw: bytes) -> str:
    tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
    tmp.write(raw)
    tmp.close()
    return tmp.name


def list_sqlite_tables(raw: bytes) -> list[str]:
    """Return all user table names in a SQLite database buffer."""
    tmp_path = _sqlite_bytes_to_temp(raw)
    try:
        conn = sqlite3.connect(tmp_path)
        cursor = conn.cursor()
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
        tables = [row[0] for row in cursor.fetchall()]
        conn.close()
        return tables
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)


def _read_sqlite(raw: bytes, report: LoadReport, table: str | None) -> pd.DataFrame:
    tmp_path = _sqlite_bytes_to_temp(raw)
    try:
        conn = sqlite3.connect(tmp_path)
        cursor = conn.cursor()
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
        tables = [row[0] for row in cursor.fetchall()]
        report.tables = tables
        if not tables:
            conn.close()
            raise LoaderError("load.error.no_data")
        target = table if (table and table in tables) else tables[0]
        report.sqlite_table = target
        safe_table = target.replace('"', '""')
        df = pd.read_sql_query(f'SELECT * FROM "{safe_table}"', conn)
        conn.close()
        return df
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)


def query_sqlite(raw: bytes, query: str) -> pd.DataFrame:
    """Execute a read-only SELECT / WITH query against an uploaded SQLite database."""
    cleaned = query.strip()
    if not cleaned:
        raise LoaderError("sqlite.error.empty_query")
    # Strip trailing semicolon only; forbid multi-statement queries
    cleaned_no_semi = cleaned.rstrip(";").strip()
    if ";" in cleaned_no_semi:
        raise LoaderError("sqlite.error.multi_statement")
    lower_q = cleaned_no_semi.lower()
    if not (lower_q.startswith("select") or lower_q.startswith("with")):
        raise LoaderError("sqlite.error.readonly")
    if _FORBIDDEN_SQL.search(cleaned_no_semi):
        raise LoaderError("sqlite.error.forbidden_keyword")

    tmp_path = _sqlite_bytes_to_temp(raw)
    try:
        conn = sqlite3.connect(f"file:{tmp_path}?mode=ro", uri=True)
        df = pd.read_sql_query(cleaned_no_semi, conn)
        conn.close()
        return df
    except Exception as exc:
        raise LoaderError("load.error.parse", detail=str(exc)) from exc
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)


def load_file(
    raw: bytes,
    file_name: str,
    *,
    separator: str | None = None,
    encoding: str | None = None,
    sheet: str | None = None,
    table: str | None = None,
    na_values: list[str] | None = None,
) -> tuple[pd.DataFrame, LoadReport]:
    """Read CSV, Excel, JSON, Parquet, or SQLite from raw bytes."""
    if not raw:
        raise LoaderError("load.error.empty")
    na_values = DEFAULT_NA_VALUES if na_values is None else na_values
    na_values = ["", *na_values]
    report = LoadReport(file_name=file_name, file_format=detect_format(file_name))

    if report.file_format == "csv":
        df = _read_csv(raw, report, separator, encoding, na_values)
    elif report.file_format == "excel":
        df = _read_excel(raw, report, sheet, na_values)
    elif report.file_format == "json":
        df = _read_json(raw, report)
    elif report.file_format == "sqlite":
        df = _read_sqlite(raw, report, table)
    else:
        df = pd.read_parquet(io.BytesIO(raw))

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


def export_dataframe(df: pd.DataFrame, fmt: str = "csv", table_name: str = "dataset") -> tuple[bytes, str, str]:
    """Serialize a DataFrame into CSV, JSON, Excel, Parquet, or SQLite bytes.

    Returns (payload_bytes, media_type, extension).
    """
    fmt_clean = fmt.lower().strip()
    if fmt_clean == "json":
        payload = df.to_json(orient="records", indent=2, date_format="iso").encode("utf-8")
        return payload, "application/json", "json"
    if fmt_clean in ("xlsx", "excel"):
        buf = io.BytesIO()
        df_out = df.copy()
        # Excel cannot serialize timezone-aware datetimes directly
        for c in df_out.columns:
            if isinstance(df_out[c].dtype, pd.DatetimeTZDtype):
                df_out[c] = df_out[c].dt.tz_localize(None)
        with pd.ExcelWriter(buf, engine="openpyxl") as writer:
            df_out.to_excel(writer, index=False, sheet_name="Data")
        return buf.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx"
    if fmt_clean == "parquet":
        buf = io.BytesIO()
        df.to_parquet(buf, index=False)
        return buf.getvalue(), "application/octet-stream", "parquet"
    if fmt_clean in ("sqlite", "db"):
        tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
        tmp_path = tmp.name
        tmp.close()
        try:
            conn = sqlite3.connect(tmp_path)
            df.to_sql(table_name or "dataset", conn, index=False, if_exists="replace")
            conn.close()
            payload = Path(tmp_path).read_bytes()
            return payload, "application/x-sqlite3", "db"
        finally:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)

    # Default CSV
    payload = df.to_csv(index=False).encode("utf-8")
    return payload, "text/csv", "csv"
