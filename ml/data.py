"""Dataset loading, validation, splitting and synthetic data generation."""

from __future__ import annotations

import hashlib
import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

from ml.schema import ALL_COLUMNS, FEATURES, PCA_FEATURES, TARGET, missing_columns

logger = logging.getLogger(__name__)

SYNTHETIC_SOURCE_LABEL = "synthetic"


class DatasetError(Exception):
    """Base error for dataset problems."""


class DatasetNotFoundError(DatasetError):
    """Raised when the dataset file does not exist."""


class DatasetValidationError(DatasetError):
    """Raised when the dataset does not match the expected schema."""


@dataclass
class ValidationReport:
    rows: int
    columns: list[str]
    missing_columns: list[str]
    missing_values: dict[str, int]
    duplicate_rows: int
    class_counts: dict[str, int]
    non_numeric_columns: list[str]
    invalid_labels: int
    negative_amounts: int
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.errors

    def to_dict(self) -> dict[str, Any]:
        return {**self.__dict__, "ok": self.ok}


def file_sha256(path: str | Path, chunk_size: int = 1 << 20) -> str:
    h = hashlib.sha256()
    with Path(path).open("rb") as fh:
        while chunk := fh.read(chunk_size):
            h.update(chunk)
    return h.hexdigest()


def validate_dataframe(df: pd.DataFrame, require_target: bool = True) -> ValidationReport:
    """Validate schema and basic data quality. Never mutates ``df``."""
    required = ALL_COLUMNS if require_target else FEATURES
    missing = missing_columns(list(df.columns), required)
    present = [c for c in required if c in df.columns]
    non_numeric = [c for c in present if not pd.api.types.is_numeric_dtype(df[c])]
    missing_values = {c: int(df[c].isna().sum()) for c in present if int(df[c].isna().sum()) > 0}

    errors: list[str] = []
    warnings: list[str] = []
    if missing:
        errors.append(f"Missing required columns: {', '.join(missing)}")
    if non_numeric:
        errors.append(f"Non-numeric columns: {', '.join(non_numeric)}")
    if len(df) == 0:
        errors.append("Dataset is empty")

    invalid_labels = 0
    class_counts: dict[str, int] = {}
    if TARGET in df.columns and TARGET not in non_numeric:
        labels = df[TARGET]
        invalid_labels = int((~labels.isin([0, 1])).sum())
        if invalid_labels:
            errors.append(f"{invalid_labels} rows have a Class value other than 0 or 1")
        class_counts = {str(int(k)): int(v) for k, v in labels[labels.isin([0, 1])].value_counts().items()}
        if require_target and class_counts.get("1", 0) == 0:
            warnings.append("No fraudulent transactions (Class = 1) present")

    negative_amounts = 0
    if "Amount" in df.columns and "Amount" not in non_numeric:
        negative_amounts = int((df["Amount"] < 0).sum())
        if negative_amounts:
            errors.append(f"{negative_amounts} rows have a negative Amount")
    if "Time" in df.columns and "Time" not in non_numeric and int((df["Time"] < 0).sum()):
        errors.append("Time contains negative values")
    if missing_values:
        warnings.append(f"Missing values found in {len(missing_values)} columns")

    dup_cols = [c for c in required if c in df.columns]
    duplicates = int(df.duplicated(subset=dup_cols).sum()) if dup_cols else 0
    if duplicates:
        warnings.append(f"{duplicates} exact duplicate rows")

    return ValidationReport(
        rows=len(df),
        columns=list(map(str, df.columns)),
        missing_columns=missing,
        missing_values=missing_values,
        duplicate_rows=duplicates,
        class_counts=class_counts,
        non_numeric_columns=non_numeric,
        invalid_labels=invalid_labels,
        negative_amounts=negative_amounts,
        errors=errors,
        warnings=warnings,
    )


def load_dataset(path: str | Path, require_target: bool = True) -> pd.DataFrame:
    """Load and validate a CSV dataset. Raises a helpful error if it is missing or invalid."""
    p = Path(path)
    if not p.exists():
        raise DatasetNotFoundError(
            f"Dataset not found at '{p}'. Download creditcard.csv from "
            "https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud and place it there "
            "(see data/README.md), or run with --profile demo to use synthetic data."
        )
    df = pd.read_csv(p)
    report = validate_dataframe(df, require_target=require_target)
    if not report.ok:
        raise DatasetValidationError("; ".join(report.errors))
    for w in report.warnings:
        logger.info("Dataset warning: %s", w)
    # Keep the original row number as a stable transaction identifier.
    df = df.reset_index(drop=True)
    df.index.name = "row_id"
    return df


@dataclass
class DataSplits:
    X_train: pd.DataFrame
    y_train: pd.Series
    X_val: pd.DataFrame
    y_val: pd.Series
    X_test: pd.DataFrame
    y_test: pd.Series
    dropped_duplicates: int

    def sizes(self) -> dict[str, dict[str, int]]:
        out = {}
        for name, y in (("train", self.y_train), ("validation", self.y_val), ("test", self.y_test)):
            out[name] = {"rows": int(len(y)), "fraud": int(y.sum()), "legitimate": int((y == 0).sum())}
        return out


def split_dataset(
    df: pd.DataFrame,
    test_size: float,
    validation_size: float,
    seed: int,
    drop_duplicates: bool = True,
) -> DataSplits:
    """Stratified train / validation / test split.

    Duplicates are removed *before* splitting so identical rows cannot appear in both
    the training data and the evaluation data (a common, silent source of leakage).
    Row indices are preserved so every split row can be traced to the original file.
    """
    before = len(df)
    if drop_duplicates:
        df = df[~df.duplicated(subset=ALL_COLUMNS, keep="first")]
    dropped = before - len(df)

    X, y = df[FEATURES], df[TARGET].astype(int)
    X_rest, X_test, y_rest, y_test = train_test_split(X, y, test_size=test_size, stratify=y, random_state=seed)
    val_fraction_of_rest = validation_size / (1.0 - test_size)
    X_train, X_val, y_train, y_val = train_test_split(
        X_rest, y_rest, test_size=val_fraction_of_rest, stratify=y_rest, random_state=seed
    )
    return DataSplits(X_train, y_train, X_val, y_val, X_test, y_test, dropped)


# --------------------------------------------------------------------------------------
# Synthetic data
# --------------------------------------------------------------------------------------

# Features whose class-conditional shift is simulated for synthetic fraud. The choice is
# arbitrary and only aims to create a learnable but imperfect demo problem. It does NOT
# reproduce the real dataset and must never be presented as real.
_SYNTHETIC_FRAUD_SHIFTS: dict[str, float] = {
    "V1": -2.5,
    "V2": 2.0,
    "V3": -4.0,
    "V4": 3.0,
    "V7": -3.0,
    "V9": -1.5,
    "V10": -3.5,
    "V11": 2.5,
    "V12": -4.0,
    "V14": -4.5,
    "V16": -2.5,
    "V17": -3.5,
    "V18": -1.2,
}


def generate_synthetic_transactions(n_rows: int = 5000, fraud_rate: float = 0.02, seed: int = 42) -> pd.DataFrame:
    """Generate clearly labelled synthetic transactions with the same schema as the Kaggle data.

    The fraud rate is intentionally higher than the real 0.172% so demo charts are readable.
    """
    rng = np.random.default_rng(seed)
    n_fraud = max(1, int(round(n_rows * fraud_rate)))
    n_legit = n_rows - n_fraud
    stds = {v: 1.9 * (0.93**i) + 0.25 for i, v in enumerate(PCA_FEATURES)}

    def _block(n: int, fraud: bool) -> pd.DataFrame:
        data: dict[str, np.ndarray] = {}
        # Fraud rows: 70% "obvious", 30% "subtle" so the problem is not trivially separable.
        strength = np.where(rng.random(n) < 0.7, 1.0, 0.25) if fraud else np.zeros(n)
        for v in PCA_FEATURES:
            base = rng.normal(0.0, stds[v], n)
            if fraud:
                base = base * 1.6 + _SYNTHETIC_FRAUD_SHIFTS.get(v, 0.0) * strength
            data[v] = np.round(base, 6)
        if fraud:
            small = rng.random(n) < 0.45
            amount = np.where(small, rng.uniform(0.0, 5.0, n), rng.lognormal(4.3, 1.2, n))
            time = rng.uniform(0, 172_792, n)
        else:
            amount = rng.lognormal(3.0, 1.35, n)
            # Diurnal pattern: fewer transactions during the night hours of each day.
            day = rng.integers(0, 2, n)
            hour = np.clip(rng.normal(14.0, 4.5, n), 0, 23.99)
            time = np.clip(day * 86_400 + hour * 3_600 + rng.uniform(0, 1, n), 0, 172_792)
        data["Time"] = np.round(time, 0)
        data["Amount"] = np.round(np.clip(amount, 0.0, 25_000.0), 2)
        data["Class"] = np.full(n, int(fraud))
        return pd.DataFrame(data)

    df = pd.concat([_block(n_legit, False), _block(n_fraud, True)], ignore_index=True)
    df = df.sample(frac=1.0, random_state=seed).sort_values("Time", kind="stable").reset_index(drop=True)
    df = df[ALL_COLUMNS]
    df.insert(0, "TransactionId", [f"SYN-{i:05d}" for i in range(1, len(df) + 1)])
    df["Source"] = SYNTHETIC_SOURCE_LABEL
    return df
