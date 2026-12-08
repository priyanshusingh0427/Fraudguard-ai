"""In-memory dataset store: loads the Kaggle dataset (if present) and the synthetic demo
dataset, attaches split membership and pre-computes model scores for fast queries."""

from __future__ import annotations

import logging
import threading
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from app.core.errors import DatasetUnavailableError, NotFoundError
from app.services.model_service import ModelService
from ml.data import (
    DatasetError,
    file_sha256,
    generate_synthetic_transactions,
    load_dataset,
    validate_dataframe,
)
from ml.predict import predicted_label, risk_category
from ml.schema import FEATURES, TARGET

logger = logging.getLogger("app.data")

DATASET_LABELS = {
    "kaggle": "Kaggle Credit Card Fraud Detection (mlg-ulb)",
    "synthetic": "FraudGuard synthetic demo data",
}

TIME_RANGES: dict[str, tuple[float, float]] = {
    "all": (0, float("inf")),
    "day1": (0, 86_400),
    "day2": (86_400, float("inf")),
    "first12h": (0, 43_200),
    "last12h": (129_600, float("inf")),
}


@dataclass
class LoadedDataset:
    name: str
    df: pd.DataFrame  # columns: id, Time, V1..V28, Amount, Class, split, [probability, predicted, risk]
    path: Path
    sha256: str
    is_synthetic: bool
    validation: dict[str, Any]
    scored_with: str | None = None
    lock: threading.Lock = field(default_factory=threading.Lock)

    @property
    def has_scores(self) -> bool:
        return "probability" in self.df.columns


class DatasetStore:
    def __init__(self, kaggle_path: Path, synthetic_path: Path, load_kaggle: bool = True) -> None:
        self.kaggle_path = kaggle_path
        self.synthetic_path = synthetic_path
        self.load_kaggle = load_kaggle
        self.datasets: dict[str, LoadedDataset] = {}
        self.errors: dict[str, str] = {}

    # ------------------------------------------------------------------ loading
    def load(self) -> None:
        if self.load_kaggle:
            try:
                self.datasets["kaggle"] = self._load("kaggle", self.kaggle_path, synthetic=False)
            except DatasetError as exc:
                self.errors["kaggle"] = str(exc)
                logger.info("Kaggle dataset not loaded: %s", exc)
        else:
            self.errors["kaggle"] = "Loading the Kaggle dataset is disabled (LOAD_KAGGLE_DATASET=false)."
        try:
            if not self.synthetic_path.exists():
                self.synthetic_path.parent.mkdir(parents=True, exist_ok=True)
                generate_synthetic_transactions().to_csv(self.synthetic_path, index=False)
            self.datasets["synthetic"] = self._load("synthetic", self.synthetic_path, synthetic=True)
        except DatasetError as exc:  # pragma: no cover - repo ships the file
            self.errors["synthetic"] = str(exc)

    def _load(self, name: str, path: Path, synthetic: bool) -> LoadedDataset:
        raw = load_dataset(path)
        report = validate_dataframe(raw).to_dict()
        df = raw[FEATURES + [TARGET]].copy()
        df[TARGET] = df[TARGET].astype(int)
        if synthetic and "TransactionId" in raw.columns:
            df.insert(0, "id", raw["TransactionId"].astype(str).to_numpy())
        else:
            df.insert(0, "id", [f"KG-{i:06d}" for i in range(len(df))])
        df["split"] = "unknown"
        logger.info("Loaded dataset", extra={"dataset": name, "rows": len(df)})
        return LoadedDataset(
            name=name, df=df, path=path, sha256=file_sha256(path), is_synthetic=synthetic, validation=report
        )

    # ------------------------------------------------------------------ scoring
    def attach_model(self, models: ModelService) -> None:
        """Score every row with the active model and attach split membership."""
        for ds in self.datasets.values():
            with ds.lock:
                for col in ("probability", "predicted", "risk"):
                    if col in ds.df.columns:
                        ds.df.drop(columns=col, inplace=True)
                ds.df["split"] = "unknown"
                ds.scored_with = None
                if not models.available:
                    continue
                pred = models.predictor
                assert pred is not None
                probs = np.concatenate(
                    [pred.predict_proba(ds.df.iloc[i : i + 50_000][FEATURES]) for i in range(0, len(ds.df), 50_000)]
                )
                ds.df["probability"] = probs
                ds.df["predicted"] = np.where(probs >= pred.threshold, "fraud", "legitimate")
                ds.df["risk"] = np.select(
                    [probs >= pred.threshold, probs >= pred.uncertain_threshold], ["high", "medium"], "low"
                )
                ds.scored_with = pred.version
                self._attach_splits(ds, models)
                logger.info("Scored dataset", extra={"dataset": ds.name, "model_version": pred.version})

    @staticmethod
    def _attach_splits(ds: LoadedDataset, models: ModelService) -> None:
        pred = models.predictor
        if pred is None or pred.metadata.get("dataset", {}).get("sha256") != ds.sha256:
            return  # model was trained on a different file: split membership unknown
        split_file = pred.directory / "splits.npz"
        if not split_file.exists():
            return
        with np.load(split_file, allow_pickle=False) as npz:
            split = np.full(len(ds.df), "excluded_duplicate", dtype=object)
            for name in ("train", "validation", "test"):
                idx = npz[name]
                idx = idx[idx < len(split)]
                split[idx] = name
        ds.df["split"] = split

    # ------------------------------------------------------------------ access
    @property
    def available(self) -> list[str]:
        return [n for n in ("kaggle", "synthetic") if n in self.datasets]

    @property
    def default(self) -> str:
        return "kaggle" if "kaggle" in self.datasets else "synthetic"

    def get(self, name: str | None) -> LoadedDataset:
        name = name or self.default
        if name not in self.datasets:
            reason = self.errors.get(name, f"Dataset '{name}' is not available")
            raise DatasetUnavailableError(reason)
        return self.datasets[name]

    def find(self, transaction_id: str) -> tuple[LoadedDataset, pd.Series]:
        tid = transaction_id.strip().upper()
        name = "synthetic" if tid.startswith("SYN-") else "kaggle" if tid.startswith("KG-") else None
        if name is None:
            raise NotFoundError(f"Unknown transaction id format '{transaction_id}'")
        ds = self.get(name)
        if name == "kaggle":
            try:
                row = int(tid.removeprefix("KG-"))
            except ValueError as exc:
                raise NotFoundError(f"Transaction '{transaction_id}' not found") from exc
            if not 0 <= row < len(ds.df):
                raise NotFoundError(f"Transaction '{transaction_id}' not found")
            return ds, ds.df.iloc[row]
        match = ds.df.index[ds.df["id"] == tid]
        if len(match) == 0:
            raise NotFoundError(f"Transaction '{transaction_id}' not found")
        return ds, ds.df.loc[match[0]]

    def info(self, name: str) -> dict[str, Any]:
        ds = self.get(name)
        df = ds.df
        fraud = int(df[TARGET].sum())
        splits = df["split"].value_counts().to_dict() if "split" in df else {}
        return {
            "name": name,
            "label": DATASET_LABELS[name],
            "is_synthetic": ds.is_synthetic,
            "file": ds.path.name,
            "sha256": ds.sha256,
            "rows": len(df),
            "fraud": fraud,
            "legitimate": int(len(df) - fraud),
            "fraud_rate": float(fraud / len(df)) if len(df) else 0.0,
            "features": FEATURES,
            "time_span_hours": float(df["Time"].max() / 3600.0),
            "amount": {
                "min": float(df["Amount"].min()),
                "max": float(df["Amount"].max()),
                "mean": float(df["Amount"].mean()),
                "median": float(df["Amount"].median()),
            },
            "validation": ds.validation,
            "scored_with_model": ds.scored_with,
            "split_counts": {str(k): int(v) for k, v in splits.items()},
        }


def filter_frame(
    df: pd.DataFrame,
    *,
    search: str | None = None,
    actual: str | None = None,
    predicted: str | None = None,
    risk: str | None = None,
    split: str | None = None,
    amount_min: float | None = None,
    amount_max: float | None = None,
    prob_min: float | None = None,
    prob_max: float | None = None,
    time_range: str | None = None,
) -> pd.DataFrame:
    mask = np.ones(len(df), dtype=bool)
    if search:
        mask &= df["id"].str.contains(search.strip(), case=False, regex=False).to_numpy()
    if actual in ("fraud", "legitimate"):
        mask &= (df[TARGET] == (1 if actual == "fraud" else 0)).to_numpy()
    if split and split != "all":
        mask &= (df["split"] == split).to_numpy()
    if amount_min is not None:
        mask &= (df["Amount"] >= amount_min).to_numpy()
    if amount_max is not None:
        mask &= (df["Amount"] <= amount_max).to_numpy()
    if time_range and time_range in TIME_RANGES and time_range != "all":
        lo, hi = TIME_RANGES[time_range]
        mask &= ((df["Time"] >= lo) & (df["Time"] < hi)).to_numpy()
    if "probability" in df.columns:
        if predicted in ("fraud", "legitimate"):
            mask &= (df["predicted"] == predicted).to_numpy()
        if risk in ("low", "medium", "high"):
            mask &= (df["risk"] == risk).to_numpy()
        if prob_min is not None:
            mask &= (df["probability"] >= prob_min).to_numpy()
        if prob_max is not None:
            mask &= (df["probability"] <= prob_max).to_numpy()
    return df[mask]


def row_to_summary(ds: LoadedDataset, row: pd.Series) -> dict[str, Any]:
    pred = None
    if "probability" in row.index and pd.notna(row.get("probability")):
        pred = {
            "fraud_probability": float(row["probability"]),
            "predicted_label": row["predicted"],
            "risk_category": row["risk"],
        }
    return {
        "id": row["id"],
        "row": int(row.name),
        "dataset": ds.name,
        "time": float(row["Time"]),
        "amount": float(row["Amount"]),
        "actual_class": int(row[TARGET]),
        "split": row["split"],
        "prediction": pred,
    }


__all__ = [
    "DATASET_LABELS",
    "TIME_RANGES",
    "DatasetStore",
    "LoadedDataset",
    "filter_frame",
    "predicted_label",
    "risk_category",
    "row_to_summary",
]
