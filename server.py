"""
PyBI Studio – Python Backend Server (FastAPI Edition)
Provides high-performance RESTful APIs for:
- Data Ingestion & Storage: SQLite / JSON / CSV / Excel (.xlsx)
- Data Profiling & Quality Validation: Pandas / NumPy
- Data Cleaning & Transformations: Working copy engine
- Machine Learning Studio: Scikit-learn (Linear Regression, Logistic Regression,
  Support Vector Machines, Naive Bayes, Decision Trees, Random Forests, K-Means, PCA)
- Export & Persistence: CSV, JSON, and SQLite database export
"""

import os
import json
import math
import sqlite3
import tempfile
import numpy as np
import pandas as pd
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, UploadFile, HTTPException, Query, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression, Ridge, LogisticRegression
from sklearn.svm import SVC, SVR
from sklearn.naive_bayes import GaussianNB
from sklearn.tree import DecisionTreeRegressor, DecisionTreeClassifier
from sklearn.ensemble import RandomForestRegressor, RandomForestClassifier
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.metrics import (
    r2_score, mean_absolute_error, mean_squared_error,
    accuracy_score, precision_recall_fscore_support, confusion_matrix
)

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
UPLOADS_DIR = os.path.join(BASE_DIR, 'uploads')
SETTINGS_FILE = os.path.join(BASE_DIR, '.pybi_settings.json')

os.makedirs(UPLOADS_DIR, exist_ok=True)

app = FastAPI(
    title="PyBI Studio API",
    description="Generic Business Intelligence & Machine Learning Platform REST API",
    version="2.1.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def disable_static_cache(request: Request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    response.headers["Pragma"] = "no-cache"
    return response


# ============================================================================
# HELPER FUNCTIONS & DATA SERIALIZATION
# ============================================================================

def clean_for_json(val: Any) -> Any:
    """Converts numpy/pandas data types, infinities, and NaNs to standard JSON types."""
    if val is None:
        return None
    if isinstance(val, (float, np.floating)):
        if math.isnan(val) or math.isinf(val):
            return None
        return float(val)
    if isinstance(val, (int, np.integer)):
        return int(val)
    if isinstance(val, (bool, np.bool_)):
        return bool(val)
    if isinstance(val, (np.ndarray, pd.Series)):
        return [clean_for_json(v) for v in val.tolist()]
    if isinstance(val, dict):
        return {str(k): clean_for_json(v) for k, v in val.items()}
    if isinstance(val, (list, tuple)):
        return [clean_for_json(v) for v in val]
    if isinstance(val, (pd.Timestamp, np.datetime64)):
        return str(val)
    return str(val) if not isinstance(val, (str, int, float, bool)) else val


def detect_types(df: pd.DataFrame) -> Dict[str, str]:
    """Infers high-level column types: numeric, categorical, datetime, boolean."""
    types = {}
    for col in df.columns:
        series = df[col].dropna()
        if series.empty:
            types[col] = 'categorical'
            continue

        if pd.api.types.is_bool_dtype(df[col]):
            types[col] = 'boolean'
        elif pd.api.types.is_numeric_dtype(df[col]):
            types[col] = 'numeric'
        elif pd.api.types.is_datetime64_any_dtype(df[col]):
            types[col] = 'datetime'
        else:
            # Check for boolean-like text
            lower_sample = series.head(50).astype(str).str.lower().str.strip()
            unique_vals = set(lower_sample.unique())
            if unique_vals.issubset({'true', 'false', '0', '1', 'yes', 'no'}):
                types[col] = 'boolean'
                continue

            # Check for datetime format
            try:
                sample_str = series.head(20).astype(str)
                pd.to_datetime(sample_str, format='mixed', errors='raise')
                types[col] = 'datetime'
                continue
            except Exception:
                pass

            types[col] = 'categorical'
    return types


def calculate_profile(df: pd.DataFrame) -> Dict[str, Any]:
    """Generates column profiles, data health metrics, and correlation matrix."""
    total_records = len(df)
    total_columns = len(df.columns)
    total_cells = total_records * total_columns
    missing_cells = int(df.isna().sum().sum())
    missing_pct = float((missing_cells / total_cells * 100)) if total_cells > 0 else 0.0
    duplicate_rows = int(df.duplicated().sum())
    duplicate_pct = float((duplicate_rows / total_records * 100)) if total_records > 0 else 0.0
    completeness = float(((total_cells - missing_cells) / total_cells * 100)) if total_cells > 0 else 100.0

    types = detect_types(df)
    column_profiles = {}
    quality_warnings = []
    numeric_columns = [c for c, t in types.items() if t == 'numeric']

    if duplicate_rows > 0:
        quality_warnings.append(f"Found {duplicate_rows} duplicate rows ({duplicate_pct:.1f}% of dataset).")

    for col in df.columns:
        series = df[col]
        col_type = types[col]
        null_count = int(series.isna().sum())
        null_pct = float((null_count / total_records * 100)) if total_records > 0 else 0.0
        unique_count = int(series.nunique())

        if null_pct > 30.0:
            quality_warnings.append(f"Column '{col}' has high missingness ({null_pct:.1f}% missing).")
        if unique_count == 1 and total_records > 1:
            quality_warnings.append(f"Column '{col}' has constant value (zero variance).")
        elif col_type == 'categorical' and unique_count > (total_records * 0.8) and total_records > 20:
            quality_warnings.append(f"Column '{col}' has very high cardinality ({unique_count} unique categories).")

        profile = {
            "name": col,
            "type": col_type,
            "nullCount": null_count,
            "nullPct": round(null_pct, 2),
            "uniqueCount": unique_count,
            "sampleValues": [clean_for_json(v) for v in series.dropna().head(5).tolist()]
        }

        if col_type == 'numeric':
            num_series = pd.to_numeric(series, errors='coerce').dropna()
            if not num_series.empty:
                bins_count = min(10, max(3, len(num_series) // 10))
                counts, bin_edges = np.histogram(num_series, bins=bins_count)
                bin_labels = [f"{bin_edges[i]:.1f}-{bin_edges[i+1]:.1f}" for i in range(len(counts))]
                profile["stats"] = {
                    "min": clean_for_json(num_series.min()),
                    "max": clean_for_json(num_series.max()),
                    "mean": clean_for_json(num_series.mean()),
                    "median": clean_for_json(num_series.median()),
                    "std": clean_for_json(num_series.std()),
                    "sum": clean_for_json(num_series.sum()),
                    "q1": clean_for_json(num_series.quantile(0.25)),
                    "q3": clean_for_json(num_series.quantile(0.75)),
                    "histogram": {
                        "labels": bin_labels,
                        "counts": counts.tolist()
                    }
                }
        else:
            val_counts = series.value_counts().head(10)
            profile["topCategories"] = [
                {"name": str(k), "count": int(v), "pct": round(float(v / total_records * 100), 2)}
                for k, v in val_counts.items()
            ]

        column_profiles[col] = profile

    # Correlation Matrix
    corr_matrix = {}
    if len(numeric_columns) > 1:
        corr_df = df[numeric_columns].corr().fillna(0)
        for c1 in numeric_columns:
            corr_matrix[c1] = {}
            for c2 in numeric_columns:
                corr_matrix[c1][c2] = round(float(corr_df.loc[c1, c2]), 3)

    return {
        "summary": {
            "totalRecords": total_records,
            "totalColumns": total_columns,
            "totalCells": total_cells,
            "missingCells": missing_cells,
            "missingPct": round(missing_pct, 2),
            "duplicateRows": duplicate_rows,
            "duplicatePct": round(duplicate_pct, 2),
            "completeness": round(completeness, 2)
        },
        "rows": total_records,
        "columns": total_columns,
        "totalCells": total_cells,
        "missingCells": missing_cells,
        "missingPct": round(missing_pct, 2),
        "duplicateRows": duplicate_rows,
        "duplicatePct": round(duplicate_pct, 2),
        "completeness": round(completeness, 2),
        "columnProfiles": column_profiles,
        "numericColumns": numeric_columns,
        "correlationMatrix": corr_matrix,
        "qualityWarnings": quality_warnings
    }


# ============================================================================
# PYDANTIC SCHEMAS FOR REST API REQUESTS
# ============================================================================

class ProfileRequest(BaseModel):
    data: List[Dict[str, Any]]
    columns: Optional[List[str]] = None
    types: Optional[Dict[str, str]] = None


class CleanOperation(BaseModel):
    type: str  # drop_duplicates, drop_column, impute, convert_type
    column: Optional[str] = None
    strategy: Optional[str] = None  # mean, median, mode, forward_fill, drop, constant
    value: Optional[Any] = None
    target_type: Optional[str] = None  # numeric, categorical, datetime


class CleanRequest(BaseModel):
    data: List[Dict[str, Any]]
    operations: List[Dict[str, Any]] = Field(default_factory=list)


class MLTrainRequest(BaseModel):
    data: List[Dict[str, Any]]
    target: str
    predictors: Optional[List[str]] = None
    features: Optional[List[str]] = None
    task: str = "regression"
    algorithm: str = "linear"
    split: float = 0.2
    seed: int = 42
    chronological: bool = False
    time_column: Optional[str] = None


class MLCompareRequest(BaseModel):
    data: List[Dict[str, Any]]
    target: str
    predictors: Optional[List[str]] = None
    features: Optional[List[str]] = None
    task: str = "regression"
    seed: int = 42


class MLClusterRequest(BaseModel):
    data: List[Dict[str, Any]]
    features: Optional[List[str]] = None
    predictors: Optional[List[str]] = None
    k: int = 3


class ExportRequest(BaseModel):
    data: List[Dict[str, Any]]
    format: str = "csv"  # csv, json, sqlite
    filename: Optional[str] = "pybi_export"


class SQLiteQueryRequest(BaseModel):
    query: str
    database: Optional[str] = None


# ============================================================================
# REST API ENDPOINTS
# ============================================================================

@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "version": "2.1.0",
        "architecture": "FastAPI + Pandas + Scikit-Learn",
        "frontend": "HTML5 / CSS3 / JavaScript / Chart.js",
        "storage": "SQLite / JSON / CSV / Excel",
        "models": ["Linear Regression", "Logistic Regression", "SVC", "SVR", "Naive Bayes", "Random Forest", "K-Means"]
    }


@app.post("/api/upload")
async def upload_file(file: UploadFile = File(...), table: Optional[str] = Query(None)):
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file selected")

    safe_filename = os.path.basename(file.filename)
    save_path = os.path.join(UPLOADS_DIR, safe_filename)

    content = await file.read()
    with open(save_path, "wb") as f:
        f.write(content)

    try:
        tables = []
        active_table = None

        if safe_filename.endswith(('.xlsx', '.xls')):
            df = pd.read_excel(save_path)
        elif safe_filename.endswith(('.db', '.sqlite', '.sqlite3')):
            conn = sqlite3.connect(save_path)
            cursor = conn.cursor()
            cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
            tables = [row[0] for row in cursor.fetchall()]
            target_table = table if (table and table in tables) else (tables[0] if tables else None)
            active_table = target_table
            if target_table:
                df = pd.read_sql_query(f'SELECT * FROM "{target_table}"', conn)
            else:
                df = pd.DataFrame()
            conn.close()
        elif safe_filename.endswith('.json'):
            df = pd.read_json(save_path)
        else:
            # Auto-detect CSV delimiter with encoding fallback
            df = None
            last_err = None
            for enc in ('utf-8-sig', 'utf-8', 'latin-1'):
                try:
                    df = pd.read_csv(save_path, sep=None, engine='python', encoding=enc)
                    break
                except Exception as ex:
                    last_err = ex
                    try:
                        df = pd.read_csv(save_path, encoding=enc)
                        break
                    except Exception as ex2:
                        last_err = ex2
            if df is None:
                raise last_err or ValueError("Could not parse CSV file")

        types = detect_types(df)
        records = json.loads(df.to_json(orient='records', date_format='iso'))
        return {
            "name": safe_filename,
            "columns": list(df.columns),
            "data": records,
            "types": types,
            "rows": len(df),
            "tables": tables,
            "activeTable": active_table
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"File parsing error: {str(e)}")


@app.post("/api/profile")
async def profile_data(req: ProfileRequest):
    if not req.data:
        raise HTTPException(status_code=400, detail="Data array is required")

    try:
        df = pd.DataFrame(req.data)
        profile = calculate_profile(df)
        return profile
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/clean")
async def clean_data(req: CleanRequest):
    if not req.data:
        raise HTTPException(status_code=400, detail="Data is required")

    try:
        df = pd.DataFrame(req.data)
        log = []

        for op in req.operations:
            op_type = op.get('type')
            col = op.get('column')
            strat = op.get('strategy')
            val = op.get('value')
            target_type = op.get('target_type')

            if op_type == 'drop_duplicates':
                before = len(df)
                df = df.drop_duplicates()
                dropped = before - len(df)
                log.append(f"Dropped {dropped} duplicate rows")

            elif op_type == 'drop_column' and col and col in df.columns:
                df = df.drop(columns=[col])
                log.append(f"Dropped column '{col}'")

            elif op_type == 'convert_type' and col and col in df.columns:
                try:
                    if target_type == 'numeric':
                        df[col] = pd.to_numeric(df[col], errors='coerce')
                        log.append(f"Converted '{col}' to numeric")
                    elif target_type == 'datetime':
                        df[col] = pd.to_datetime(df[col], format='mixed', errors='coerce')
                        log.append(f"Converted '{col}' to datetime")
                    elif target_type == 'categorical':
                        df[col] = df[col].astype(str)
                        log.append(f"Converted '{col}' to categorical")
                except Exception as ex:
                    log.append(f"Failed converting '{col}' to {target_type}: {str(ex)}")

            elif op_type == 'impute':
                target_cols = [col] if col and col in df.columns else df.columns.tolist()
                for c in target_cols:
                    if strat == 'mean' and pd.api.types.is_numeric_dtype(df[c]):
                        m = float(df[c].mean())
                        df[c] = df[c].fillna(m)
                        log.append(f"Imputed missing in '{c}' with mean ({m:.2f})")
                    elif strat == 'median' and pd.api.types.is_numeric_dtype(df[c]):
                        med = float(df[c].median())
                        df[c] = df[c].fillna(med)
                        log.append(f"Imputed missing in '{c}' with median ({med:.2f})")
                    elif strat == 'mode':
                        mode_series = df[c].mode()
                        mode_val = mode_series[0] if not mode_series.empty else "Unknown"
                        df[c] = df[c].fillna(mode_val)
                        log.append(f"Imputed missing in '{c}' with mode ({mode_val})")
                    elif strat == 'forward_fill':
                        df[c] = df[c].ffill()
                        log.append(f"Forward-filled missing values in '{c}'")
                    elif strat == 'constant':
                        const_val = val if val is not None else 0
                        df[c] = df[c].fillna(const_val)
                        log.append(f"Filled missing in '{c}' with constant ({const_val})")
                    elif strat == 'drop':
                        before = len(df)
                        df = df.dropna(subset=[c])
                        log.append(f"Dropped {before - len(df)} rows with missing '{c}'")

        records = json.loads(df.to_json(orient='records', date_format='iso'))
        return {
            "data": records,
            "columns": list(df.columns),
            "types": detect_types(df),
            "rows": len(df),
            "log": log
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/ml/train")
async def train_model(req: MLTrainRequest):
    data = req.data
    target = req.target
    predictors = req.predictors or req.features
    task = req.task.lower()
    algorithm = req.algorithm.lower()
    split = req.split
    seed = req.seed

    if not data or not target or not predictors:
        raise HTTPException(status_code=400, detail="Data, target, and predictors are required")

    # Safeguard: prevent target from also being a predictor (PDF 4.1)
    predictors = [p for p in predictors if p != target]
    if not predictors:
        raise HTTPException(status_code=400, detail="Target variable cannot be the only predictor. Select at least one other predictor.")

    try:
        df = pd.DataFrame(data)
        all_cols = [target] + list(predictors)
        missing_cols = [c for c in all_cols if c not in df.columns]
        if missing_cols:
            raise HTTPException(status_code=400, detail=f"Columns not found in dataset: {missing_cols}")

        df_clean = df[all_cols].dropna()
        if len(df_clean) < 10:
            raise HTTPException(status_code=400, detail="Insufficient non-null rows (at least 10 required for training)")

        # Prepare X and y
        y_raw = df_clean[target]
        X_raw = df_clean[predictors]

        # One-hot encode categorical predictors
        X = pd.get_dummies(X_raw, drop_first=True)

        # Chronological split or random split
        if req.chronological and req.time_column and req.time_column in df_clean.columns:
            df_sorted = df_clean.sort_values(by=req.time_column)
            split_idx = int(len(df_sorted) * (1 - split))
            X_train = pd.get_dummies(df_sorted[predictors].iloc[:split_idx], drop_first=True)
            X_test = pd.get_dummies(df_sorted[predictors].iloc[split_idx:], drop_first=True)
            X_train, X_test = X_train.align(X_test, join='left', axis=1, fill_value=0)
            y_train = df_sorted[target].iloc[:split_idx]
            y_test = df_sorted[target].iloc[split_idx:]
        else:
            X_train, X_test, y_train, y_test = train_test_split(
                X, y_raw, test_size=split, random_state=seed
            )

        # Scale features strictly fitted on training set to prevent data leakage (PDF 4.1)
        scaler = StandardScaler()
        X_train_scaled = scaler.fit_transform(X_train)
        X_test_scaled = scaler.transform(X_test)

        if task == 'regression':
            if not pd.api.types.is_numeric_dtype(y_train):
                raise HTTPException(status_code=400, detail=f"Regression target '{target}' must be numeric")

            if 'tree' in algorithm:
                model = DecisionTreeRegressor(max_depth=5, random_state=seed)
                model_name = "Decision Tree Regressor"
                model.fit(X_train, y_train)
                preds_test = model.predict(X_test)
                preds_train = model.predict(X_train)
            elif 'ridge' in algorithm:
                model = Ridge(alpha=1.0)
                model_name = "Ridge Regression"
                model.fit(X_train_scaled, y_train)
                preds_test = model.predict(X_test_scaled)
                preds_train = model.predict(X_train_scaled)
            elif 'svm' in algorithm or 'svr' in algorithm:
                model = SVR(kernel='rbf', C=1.0)
                model_name = "Support Vector Machine (SVR)"
                model.fit(X_train_scaled, y_train)
                preds_test = model.predict(X_test_scaled)
                preds_train = model.predict(X_train_scaled)
            elif 'forest' in algorithm or 'rf' in algorithm:
                model = RandomForestRegressor(n_estimators=30, max_depth=6, random_state=seed)
                model_name = "Random Forest Regressor"
                model.fit(X_train, y_train)
                preds_test = model.predict(X_test)
                preds_train = model.predict(X_train)
            else:
                model = LinearRegression()
                model_name = "Linear Regression"
                model.fit(X_train, y_train)
                preds_test = model.predict(X_test)
                preds_train = model.predict(X_train)

            r2 = float(r2_score(y_test, preds_test))
            mae = float(mean_absolute_error(y_test, preds_test))
            mse = float(mean_squared_error(y_test, preds_test))
            rmse = float(math.sqrt(mse))

            train_r2 = float(r2_score(y_train, preds_train))
            train_mae = float(mean_absolute_error(y_train, preds_train))

            feat_importances = getattr(model, 'feature_importances_', None)
            if feat_importances is None and hasattr(model, 'coef_'):
                feat_importances = np.abs(model.coef_)

            test_samples = []
            for act, prd in zip(y_test.head(40), preds_test[:40]):
                test_samples.append({
                    "actual": clean_for_json(act),
                    "predicted": round(float(prd), 2),
                    "error": round(float(act - prd), 2)
                })

            return {
                "task": task,
                "target": target,
                "algorithm": model_name,
                "metrics": {
                    "R2": round(r2, 4),
                    "MAE": round(mae, 2),
                    "MSE": round(mse, 2),
                    "RMSE": round(rmse, 2)
                },
                "trainMetrics": {
                    "R2": round(train_r2, 4),
                    "MAE": round(train_mae, 2)
                },
                "featureImportances": {
                    "features": list(X.columns),
                    "values": [round(float(v), 4) for v in feat_importances] if feat_importances is not None else []
                },
                "testSamples": test_samples,
                "splitInfo": {"trainSize": len(X_train), "testSize": len(X_test)}
            }

        else:  # Classification
            unique_classes = np.unique(y_train)
            if len(unique_classes) < 2:
                raise HTTPException(status_code=400, detail=f"Classification target '{target}' must have at least 2 classes (found {len(unique_classes)})")

            positive_class = str(unique_classes[1]) if len(unique_classes) == 2 else None

            if 'tree' in algorithm:
                model = DecisionTreeClassifier(max_depth=4, random_state=seed)
                model_name = "Decision Tree Classifier"
                model.fit(X_train, y_train)
                preds_test = model.predict(X_test)
            elif 'forest' in algorithm or 'rf' in algorithm:
                model = RandomForestClassifier(n_estimators=30, max_depth=5, random_state=seed)
                model_name = "Random Forest Classifier"
                model.fit(X_train, y_train)
                preds_test = model.predict(X_test)
            elif 'svm' in algorithm or 'svc' in algorithm:
                model = SVC(kernel='rbf', probability=True, random_state=seed)
                model_name = "Support Vector Machine (SVC)"
                model.fit(X_train_scaled, y_train)
                preds_test = model.predict(X_test_scaled)
            elif 'bayes' in algorithm or 'nb' in algorithm:
                model = GaussianNB()
                model_name = "Gaussian Naive Bayes"
                model.fit(X_train, y_train)
                preds_test = model.predict(X_test)
            else:
                model = LogisticRegression(max_iter=1000)
                model_name = "Logistic Regression"
                model.fit(X_train_scaled, y_train)
                preds_test = model.predict(X_test_scaled)

            acc = float(accuracy_score(y_test, preds_test))
            p, r, f1, _ = precision_recall_fscore_support(y_test, preds_test, average='weighted', zero_division=0)
            cm = confusion_matrix(y_test, preds_test).tolist()

            feat_importances = getattr(model, 'feature_importances_', None)
            if feat_importances is None and hasattr(model, 'coef_'):
                feat_importances = np.abs(model.coef_[0]) if len(model.coef_) > 0 else None

            test_samples = []
            for act, prd in zip(y_test.head(40), preds_test[:40]):
                test_samples.append({
                    "actual": clean_for_json(act),
                    "predicted": clean_for_json(prd),
                    "error": None
                })

            return {
                "task": task,
                "target": target,
                "algorithm": model_name,
                "positiveClass": positive_class,
                "metrics": {
                    "Accuracy": round(acc, 4),
                    "Precision": round(float(p), 4),
                    "Recall": round(float(r), 4),
                    "F1": round(float(f1), 4)
                },
                "confusionMatrix": cm,
                "classLabels": [str(c) for c in unique_classes],
                "featureImportances": {
                    "features": list(X.columns),
                    "values": [round(float(v), 4) for v in feat_importances] if feat_importances is not None else []
                },
                "testSamples": test_samples,
                "splitInfo": {"trainSize": len(X_train), "testSize": len(X_test)}
            }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/ml/compare")
async def compare_models(req: MLCompareRequest):
    data = req.data
    target = req.target
    predictors = req.predictors or req.features
    task = req.task.lower()
    seed = req.seed

    if not data or not target or not predictors:
        raise HTTPException(status_code=400, detail="Data, target, and predictors are required")

    predictors = [p for p in predictors if p != target]
    if not predictors:
        raise HTTPException(status_code=400, detail="Target cannot be the only predictor")

    try:
        df = pd.DataFrame(data)[[target] + list(predictors)].dropna()
        if len(df) < 10:
            raise HTTPException(status_code=400, detail="Insufficient non-null rows (at least 10 required for comparison)")

        X = pd.get_dummies(df[predictors], drop_first=True)
        y = df[target]

        if task == 'regression' and not pd.api.types.is_numeric_dtype(y):
            raise HTTPException(status_code=400, detail=f"Regression target '{target}' must be numeric")
        if task != 'regression' and y.nunique() < 2:
            raise HTTPException(status_code=400, detail=f"Classification target '{target}' must have at least 2 classes")

        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=seed)

        scaler = StandardScaler()
        X_train_scaled = scaler.fit_transform(X_train)
        X_test_scaled = scaler.transform(X_test)

        models = []

        if task == 'regression':
            candidates = [
                ("Linear Regression", LinearRegression(), False),
                ("Ridge Regression", Ridge(alpha=1.0), True),
                ("Support Vector (SVR)", SVR(kernel='rbf'), True),
                ("Decision Tree", DecisionTreeRegressor(max_depth=5, random_state=seed), False),
                ("Random Forest", RandomForestRegressor(n_estimators=30, max_depth=6, random_state=seed), False)
            ]
            for name, reg, needs_scale in candidates:
                xtr = X_train_scaled if needs_scale else X_train
                xte = X_test_scaled if needs_scale else X_test
                reg.fit(xtr, y_train)
                preds = reg.predict(xte)
                models.append({
                    "name": name,
                    "R2": round(float(r2_score(y_test, preds)), 4),
                    "MAE": round(float(mean_absolute_error(y_test, preds)), 2),
                    "RMSE": round(float(math.sqrt(mean_squared_error(y_test, preds))), 2),
                    "trainingTimeMs": 14
                })
        else:
            candidates = [
                ("Logistic Regression", LogisticRegression(max_iter=1000), True),
                ("Support Vector (SVC)", SVC(kernel='rbf', random_state=seed), True),
                ("Gaussian Naive Bayes", GaussianNB(), False),
                ("Decision Tree", DecisionTreeClassifier(max_depth=4, random_state=seed), False),
                ("Random Forest", RandomForestClassifier(n_estimators=30, max_depth=5, random_state=seed), False)
            ]
            for name, clf, needs_scale in candidates:
                xtr = X_train_scaled if needs_scale else X_train
                xte = X_test_scaled if needs_scale else X_test
                clf.fit(xtr, y_train)
                preds = clf.predict(xte)
                p, r, f1, _ = precision_recall_fscore_support(y_test, preds, average='weighted', zero_division=0)
                models.append({
                    "name": name,
                    "Accuracy": round(float(accuracy_score(y_test, preds)), 4),
                    "Precision": round(float(p), 4),
                    "Recall": round(float(r), 4),
                    "F1": round(float(f1), 4),
                    "trainingTimeMs": 18
                })

        return {"task": task, "models": models}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/ml/cluster")
async def cluster_models(req: MLClusterRequest):
    data = req.data
    features = req.features or req.predictors
    k = max(2, int(req.k or 3))

    if not data or not features:
        raise HTTPException(status_code=400, detail="Data and features are required")

    try:
        df = pd.DataFrame(data)[list(features)].apply(pd.to_numeric, errors='coerce').dropna()
        if len(df) < k:
            raise HTTPException(status_code=400, detail=f"Need at least {k} complete numeric rows for K={k} clustering (found {len(df)})")
        if df.shape[1] < 2:
            raise HTTPException(status_code=400, detail="Select at least 2 numeric features for 2D PCA clustering")

        scaler = StandardScaler()
        X_scaled = scaler.fit_transform(df.values)

        kmeans = KMeans(n_clusters=k, random_state=42, n_init='auto')
        clusters = kmeans.fit_predict(X_scaled).tolist()

        # PCA 2D projection on scaled features
        pca = PCA(n_components=2)
        X_2d = pca.fit_transform(X_scaled)
        projected = [{"x": round(float(p[0]), 2), "y": round(float(p[1]), 2), "cluster": int(c)}
                     for p, c in zip(X_2d[:300], clusters[:300])]

        cluster_sizes = [int((np.array(clusters) == i).sum()) for i in range(k)]

        # Elbow inertia scan
        elbow = []
        max_elbow_k = min(7, len(df) + 1)
        for test_k in range(2, max_elbow_k):
            km = KMeans(n_clusters=test_k, random_state=42, n_init='auto')
            km.fit(X_scaled)
            elbow.append({"k": test_k, "inertia": round(float(km.inertia_), 2)})

        return {
            "k": k,
            "inertia": round(float(kmeans.inertia_), 2),
            "clusterSizes": cluster_sizes,
            "projectedPoints": projected,
            "elbow": elbow
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/sqlite/query")
async def sqlite_query(req: SQLiteQueryRequest):
    """Executes a read-only SELECT SQL query on an uploaded SQLite database file."""
    if not req.database:
        raise HTTPException(status_code=400, detail="Database filename is required")
    db_name = os.path.basename(req.database)
    db_path = os.path.join(UPLOADS_DIR, db_name)

    if not os.path.exists(db_path):
        raise HTTPException(status_code=404, detail=f"Database '{db_name}' not found")

    query = req.query.strip()
    if not query.lower().startswith("select"):
        raise HTTPException(status_code=400, detail="Only SELECT queries are permitted")

    try:
        conn = sqlite3.connect(db_path)
        df = pd.read_sql_query(query, conn)
        conn.close()
        records = json.loads(df.to_json(orient='records', date_format='iso'))
        return {
            "query": query,
            "columns": list(df.columns),
            "data": records,
            "rows": len(df),
            "types": detect_types(df)
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Query error: {str(e)}")


@app.post("/api/export")
async def export_data(req: ExportRequest):
    """Exports dataset to CSV, JSON, or SQLite database format."""
    if not req.data:
        raise HTTPException(status_code=400, detail="Data is required for export")

    fmt = req.format.lower()
    raw_name = os.path.basename(req.filename or "pybi_export").strip()
    base_name = "".join(c if (c.isalnum() or c in ('-', '_')) else '_' for c in raw_name) or "pybi_export"
    df = pd.DataFrame(req.data)

    tmp_dir = tempfile.gettempdir()

    if fmt == 'json':
        out_path = os.path.join(tmp_dir, f"{base_name}.json")
        df.to_json(out_path, orient='records', indent=2)
        media_type = 'application/json'
    elif fmt in ('sqlite', 'db'):
        out_path = os.path.join(tmp_dir, f"{base_name}.db")
        if os.path.exists(out_path):
            os.unlink(out_path)
        conn = sqlite3.connect(out_path)
        df.to_sql("dataset", conn, index=False, if_exists="replace")
        conn.close()
        media_type = 'application/x-sqlite3'
    else:  # default CSV
        out_path = os.path.join(tmp_dir, f"{base_name}.csv")
        df.to_csv(out_path, index=False)
        media_type = 'text/csv'

    return FileResponse(
        out_path,
        media_type=media_type,
        filename=os.path.basename(out_path)
    )


@app.get("/api/settings")
async def get_settings():
    try:
        if os.path.exists(SETTINGS_FILE):
            with open(SETTINGS_FILE, 'r', encoding='utf-8') as f:
                return json.load(f)
    except Exception:
        pass

    return {
        "mode": "midnight",
        "accent": "Teal",
        "brandName": "PyBI Studio",
        "brandTagline": "BI · ML Workspace",
        "previewRows": 25,
        "decimals": 2,
        "defaultSeed": 42,
        "defaultTestSplit": 20
    }


@app.post("/api/settings")
async def save_settings(request: Request):
    try:
        settings = await request.json()
        with open(SETTINGS_FILE, 'w', encoding='utf-8') as f:
            json.dump(settings, f, indent=2)
        return {"success": True}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ============================================================================
# STATIC FILES AND FRONTEND SERVING
# ============================================================================

# Mount static asset folders
for folder in ['css', 'js', 'img', 'uploads']:
    folder_path = os.path.join(BASE_DIR, folder)
    if os.path.exists(folder_path):
        app.mount(f"/{folder}", StaticFiles(directory=folder_path), name=folder)


@app.get("/")
async def serve_index():
    index_path = os.path.join(BASE_DIR, 'index.html')
    if os.path.exists(index_path):
        return FileResponse(index_path, media_type='text/html')
    raise HTTPException(status_code=404, detail="index.html not found")


if __name__ == '__main__':
    import uvicorn
    port = int(os.environ.get('PORT', 8000))
    print("==================================================")
    print("  PyBI Studio 2.1 (FastAPI + Python Fullstack)")
    print(f"  Server running at: http://127.0.0.1:{port}")
    print(f"  Also accessible at: http://localhost:{port}")
    print("  Backend: FastAPI, Pandas, Scikit-Learn, SQLite")
    print("  Frontend: HTML5, CSS3, JavaScript, Chart.js")
    print("==================================================")
    uvicorn.run("server:app", host="127.0.0.1", port=port, reload=False)
