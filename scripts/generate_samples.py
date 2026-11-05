"""Generate the three sample datasets shipped with PyBI Studio.

    python scripts/generate_samples.py

The data is synthetic but realistic, and reproducible (fixed seed). Each dataset
comes from a different domain named in the project brief (business, education,
engineering), which lets us prove the app works on any data without code changes.

Each dataset also contains *deliberate quality problems* (missing values,
duplicates, outliers, inconsistent labels) so the Quality and Prepare pages have
something real to detect and fix.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

OUT_DIR = Path(__file__).resolve().parent.parent / "sample_data"
SEED = 42


def _inject_missing(df: pd.DataFrame, column: str, fraction: float, rng: np.random.Generator) -> None:
    """Blank out a random fraction of a column (in place)."""
    idx = rng.choice(df.index, size=int(len(df) * fraction), replace=False)
    df.loc[idx, column] = np.nan


def make_sales(rng: np.random.Generator, n: int = 2000) -> pd.DataFrame:
    """Business: two years of retail orders with seasonality."""
    regions = ["North", "South", "East", "West", "Center"]
    catalog = {
        "Electronics": {"Laptop": 950, "Smartphone": 620, "Headphones": 85},
        "Furniture": {"Desk": 240, "Chair": 130, "Shelf": 75},
        "Office Supplies": {"Paper": 12, "Pens": 6, "Binder": 9},
        "Clothing": {"Jacket": 110, "T-Shirt": 22, "Shoes": 70},
    }
    dates = pd.to_datetime("2023-01-01") + pd.to_timedelta(rng.integers(0, 730, n), unit="D")
    # Seasonality: more orders in Nov/Dec -> resample dates with weights
    month_weight = np.where(dates.month.isin([11, 12]), 2.0, 1.0)
    dates = pd.DatetimeIndex(rng.choice(dates, size=n, p=month_weight / month_weight.sum()))

    categories = rng.choice(list(catalog), n, p=[0.3, 0.2, 0.3, 0.2])
    products = [rng.choice(list(catalog[c])) for c in categories]
    base_price = np.array([catalog[c][p] for c, p in zip(categories, products)], dtype=float)
    unit_price = np.round(base_price * rng.normal(1, 0.05, n), 2)
    quantity = rng.poisson(3, n) + 1
    discount = rng.choice([0, 0.05, 0.1, 0.15, 0.2], n, p=[0.5, 0.2, 0.15, 0.1, 0.05])
    # Slow growth: year 2 sells ~12% more per order
    growth = np.where(dates.year == 2024, 1.12, 1.0)
    revenue = np.round(unit_price * quantity * (1 - discount) * growth, 2)
    satisfaction = np.clip(np.round(rng.normal(4.0, 0.7, n) - discount * 2, 1), 1, 5)

    df = pd.DataFrame(
        {
            "order_id": [f"ORD-{i:05d}" for i in range(1, n + 1)],
            "order_date": dates.strftime("%Y-%m-%d"),
            "region": rng.choice(regions, n, p=[0.25, 0.2, 0.2, 0.2, 0.15]),
            "sales_channel": rng.choice(["Online", "Store", "Phone"], n, p=[0.55, 0.35, 0.1]),
            "product_category": categories,
            "product": products,
            "unit_price": unit_price,
            "quantity": quantity,
            "discount": discount,
            "revenue": revenue,
            "customer_satisfaction": satisfaction,
        }
    ).sort_values("order_date", ignore_index=True)

    # --- deliberate quality issues ---
    _inject_missing(df, "customer_satisfaction", 0.08, rng)
    _inject_missing(df, "region", 0.02, rng)
    outliers = rng.choice(df.index, 6, replace=False)
    df.loc[outliers, "quantity"] = rng.integers(80, 150, 6)  # bulk-order outliers
    df.loc[outliers, "revenue"] = np.round(df.loc[outliers, "unit_price"] * df.loc[outliers, "quantity"], 2)
    df = pd.concat([df, df.sample(15, random_state=SEED)], ignore_index=True)  # duplicated rows
    return df


def make_students(rng: np.random.Generator, n: int = 1000) -> pd.DataFrame:
    """Education: student habits and their final exam result."""
    study = np.clip(rng.normal(12, 5, n), 0, 35).round(1)
    attendance = np.clip(rng.normal(85, 10, n), 30, 100).round(1)
    sleep = np.clip(rng.normal(7, 1.2, n), 3, 11).round(1)
    previous = np.clip(rng.normal(62, 14, n), 0, 100).round(0)
    internet = rng.choice(["Yes", "No"], n, p=[0.8, 0.2])
    parental = rng.choice(["No diploma", "High School", "Bachelor", "Master", "PhD"], n, p=[0.1, 0.35, 0.3, 0.18, 0.07])
    parental_bonus = pd.Series(parental).map({"No diploma": 0, "High School": 1, "Bachelor": 2.5, "Master": 3.5, "PhD": 4}).to_numpy()

    final = (
        0.45 * previous
        + 1.1 * study
        + 0.15 * attendance
        - 1.5 * np.abs(sleep - 7.5)
        + parental_bonus
        + np.where(internet == "Yes", 2, 0)
        + rng.normal(0, 6, n)
    )
    final = np.clip(final, 0, 100).round(1)

    df = pd.DataFrame(
        {
            "student_id": [f"STU-{i:04d}" for i in range(1, n + 1)],
            "gender": rng.choice(["Female", "Male"], n),
            "age": rng.integers(17, 25, n),
            "school": rng.choice(["Lycée Pasteur", "Lycée Ibn Khaldoun", "Lycée El Feth"], n),
            "parental_education": parental,
            "internet_access": internet,
            "study_hours_week": study,
            "attendance_rate": attendance,
            "sleep_hours": sleep,
            "previous_score": previous,
            "final_score": final,
            "passed": np.where(final >= 50, "Yes", "No"),
        }
    )

    # --- deliberate quality issues ---
    _inject_missing(df, "sleep_hours", 0.06, rng)
    _inject_missing(df, "parental_education", 0.04, rng)
    messy = rng.choice(df.index, 25, replace=False)
    df.loc[messy, "internet_access"] = df.loc[messy, "internet_access"].str.lower()  # "yes" vs "Yes"
    df.loc[rng.choice(df.index, 3, replace=False), "age"] = 99  # impossible ages (typos)
    return df


def make_sensors(rng: np.random.Generator, hours: int = 24 * 60, machines: int = 4) -> pd.DataFrame:
    """Engineering: hourly sensor readings for several machines, with failures."""
    frames = []
    for m in range(1, machines + 1):
        t = pd.date_range("2024-03-01", periods=hours, freq="h")
        daily = np.sin(2 * np.pi * t.hour / 24)  # day/night load cycle
        wear = np.linspace(0, 1, hours) * rng.uniform(0.5, 1.5)  # slow degradation
        rpm = np.round(1500 + 200 * daily + rng.normal(0, 40, hours))
        temperature = np.round(60 + 8 * daily + 10 * wear + rng.normal(0, 2, hours), 2)
        vibration = np.round(2.0 + 1.5 * wear + rng.gamma(2, 0.2, hours), 3)
        pressure = np.round(rng.normal(5.0, 0.3, hours), 3)
        power = np.round(rpm * 0.02 + temperature * 0.1 + rng.normal(0, 1, hours), 2)
        risk = 0.06 * (temperature - 70) + 1.2 * (vibration - 3.5)
        failure = (rng.random(hours) < 1 / (1 + np.exp(-risk * 2 + 3))).astype(int)
        frames.append(
            pd.DataFrame(
                {
                    "timestamp": t.strftime("%Y-%m-%d %H:%M"),
                    "machine_id": f"M-{m:02d}",
                    "temperature_c": temperature,
                    "vibration_mm_s": vibration,
                    "pressure_bar": pressure,
                    "rpm": rpm.astype(int),
                    "power_kw": power,
                    "failure": failure,
                }
            )
        )
    df = pd.concat(frames, ignore_index=True)

    # --- deliberate quality issues ---
    _inject_missing(df, "pressure_bar", 0.03, rng)
    _inject_missing(df, "temperature_c", 0.01, rng)
    spikes = rng.choice(df.index, 10, replace=False)
    df.loc[spikes, "temperature_c"] = rng.uniform(250, 400, 10).round(2)  # faulty sensor spikes
    return df


def main() -> None:
    rng = np.random.default_rng(SEED)
    OUT_DIR.mkdir(exist_ok=True)
    for name, builder in [("sales", make_sales), ("students", make_students), ("sensors", make_sensors)]:
        df = builder(rng)
        path = OUT_DIR / f"{name}.csv"
        df.to_csv(path, index=False)
        print(f"{path.name:<14} {len(df):>6} rows × {df.shape[1]} cols")


if __name__ == "__main__":
    main()
