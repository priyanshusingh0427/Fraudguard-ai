"""Load trained artifacts safely and score transactions.

Security note: ``joblib``/pickle files can execute code when loaded. This module only
loads model files that (1) live inside the configured models directory and (2) match
the SHA-256 checksum recorded in ``metadata.json`` at training time. Never point it at
model files obtained from untrusted sources, and the API never accepts model uploads.
"""

from __future__ import annotations

import json
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from ml.data import file_sha256
from ml.registry import read_registry
from ml.schema import FEATURES

MODEL_FILE = "model.joblib"
METADATA_FILE = "metadata.json"


class ModelNotAvailableError(Exception):
    """No trained model is available."""


class ModelIntegrityError(Exception):
    """Model file failed path or checksum verification."""


def risk_category(probability: float, threshold: float, uncertain_threshold: float) -> str:
    if probability >= threshold:
        return "high"
    if probability >= uncertain_threshold:
        return "medium"
    return "low"


def predicted_label(probability: float, threshold: float) -> str:
    return "fraud" if probability >= threshold else "legitimate"


@dataclass
class FraudPredictor:
    version: str
    metadata: dict[str, Any]
    bundle: dict[str, Any]
    directory: Path

    @property
    def threshold(self) -> float:
        return float(self.bundle["threshold"])

    @property
    def uncertain_threshold(self) -> float:
        return float(self.bundle["uncertain_threshold"])

    @property
    def is_demo(self) -> bool:
        return bool(self.metadata.get("demo", False))

    def predict_proba(self, X: pd.DataFrame) -> np.ndarray:
        return self.bundle["estimator"].predict_proba(X[FEATURES])[:, 1]

    def predict(self, X: pd.DataFrame) -> list[dict[str, Any]]:
        t0 = time.perf_counter()
        probs = self.predict_proba(X)
        elapsed = (time.perf_counter() - t0) * 1000
        return [
            {
                "fraud_probability": float(p),
                "predicted_label": predicted_label(p, self.threshold),
                "risk_category": risk_category(p, self.threshold, self.uncertain_threshold),
                "processing_ms": elapsed / max(len(X), 1),
            }
            for p in probs
        ]


def _safe_dir(models_dir: Path, version: str) -> Path:
    root = models_dir.resolve()
    target = (root / version).resolve()
    if not target.is_relative_to(root) or target == root:
        raise ModelIntegrityError(f"Refusing to load model outside '{root}'")
    return target


def load_predictor(models_dir: str | Path, version: str | None = None) -> FraudPredictor:
    models_dir = Path(models_dir)
    if version is None:
        version = read_registry(models_dir).get("active")
    if not version:
        raise ModelNotAvailableError(
            "No trained model found. Run `python -m ml.train` (real data) or "
            "`python -m ml.train --profile demo` (synthetic demo model)."
        )
    directory = _safe_dir(models_dir, version)
    model_path, meta_path = directory / MODEL_FILE, directory / METADATA_FILE
    if not model_path.exists() or not meta_path.exists():
        raise ModelNotAvailableError(f"Model files for version '{version}' are missing")
    with meta_path.open("r", encoding="utf-8") as fh:
        metadata = json.load(fh)
    expected = metadata.get("artifact_sha256")
    if not expected or file_sha256(model_path) != expected:
        raise ModelIntegrityError(f"Checksum mismatch for model '{version}'; refusing to load")
    bundle = joblib.load(model_path)
    return FraudPredictor(version=version, metadata=metadata, bundle=bundle, directory=directory)
