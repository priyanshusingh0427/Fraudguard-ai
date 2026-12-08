"""Loads the active model version at startup (checksum-verified) and exposes predictions,
SHAP explanations and the evaluation artifacts produced by ``ml.train``."""

from __future__ import annotations

import json
import logging
import threading
from pathlib import Path
from typing import Any

import pandas as pd

from app.core.errors import ModelUnavailableError, NotFoundError
from ml.explain import ShapExplainer
from ml.predict import (
    FraudPredictor,
    ModelIntegrityError,
    ModelNotAvailableError,
    load_predictor,
)
from ml.registry import read_registry

logger = logging.getLogger("app.model")


class ModelService:
    def __init__(self, models_dir: Path, pinned_version: str | None = None) -> None:
        self.models_dir = models_dir
        self.pinned_version = pinned_version
        self.predictor: FraudPredictor | None = None
        self.metrics: dict[str, Any] | None = None
        self.explainability: dict[str, Any] | None = None
        self.error: str | None = None
        self._explainer: ShapExplainer | None = None
        self._explainer_error: str | None = None
        self._lock = threading.Lock()

    # ------------------------------------------------------------------ lifecycle
    def load(self) -> None:
        self.predictor, self.metrics, self.explainability, self._explainer = None, None, None, None
        self._explainer_error = None
        try:
            self.predictor = load_predictor(self.models_dir, self.pinned_version)
            self.metrics = self._read_json("metrics.json")
            self.explainability = self._read_json("explainability.json")
            self.error = None
            logger.info("Model loaded", extra={"model_version": self.predictor.version, "demo": self.predictor.is_demo})
        except (ModelNotAvailableError, ModelIntegrityError) as exc:
            self.error = str(exc)
            logger.warning("Model not loaded: %s", exc)
        except (ImportError, AttributeError, ValueError) as exc:
            # Usually a library-version mismatch between training and serving environments.
            self.predictor = None
            self.error = (
                f"Model could not be deserialised ({type(exc).__name__}). Check library versions match training."
            )
            logger.error("Model load failed: %s", exc)

    def _read_json(self, name: str) -> dict[str, Any] | None:
        assert self.predictor is not None
        path = self.predictor.directory / name
        if not path.exists():
            return None
        with path.open("r", encoding="utf-8") as fh:
            return json.load(fh)

    # ------------------------------------------------------------------ properties
    @property
    def available(self) -> bool:
        return self.predictor is not None

    def require(self) -> FraudPredictor:
        if self.predictor is None:
            raise ModelUnavailableError(
                self.error or "No trained model is available. Train one with `python -m ml.train`."
            )
        return self.predictor

    @property
    def version(self) -> str | None:
        return self.predictor.version if self.predictor else None

    @property
    def display_name(self) -> str:
        return self.predictor.metadata.get("display_name", "unknown") if self.predictor else "unavailable"

    # ------------------------------------------------------------------ explanations
    def explainer(self) -> ShapExplainer | None:
        if self.predictor is None:
            return None
        with self._lock:
            if self._explainer is None and self._explainer_error is None:
                try:
                    b = self.predictor.bundle
                    self._explainer = ShapExplainer(b["base_pipeline"], b["model_type"], b.get("background"))
                except Exception as exc:  # noqa: BLE001  # pragma: no cover
                    self._explainer_error = str(exc)
                    logger.warning("SHAP explainer unavailable: %s", exc)
        return self._explainer

    def explain(self, X: pd.DataFrame, top_k: int = 30) -> dict[str, Any] | None:
        exp = self.explainer()
        return exp.explain_one(X, top_k=top_k) if exp else None

    # ------------------------------------------------------------------ metadata
    def summary(self) -> dict[str, Any] | None:
        if self.predictor is None:
            return None
        m = self.predictor.metadata
        return {
            "version": m["version"],
            "model_id": m["model_id"],
            "display_name": m["display_name"],
            "model_type": m["model_type"],
            "is_demo": m.get("demo", False),
            "imbalance_strategy": m["imbalance_strategy"],
            "calibration": m["calibration"]["method"],
            "threshold": m["threshold"],
            "uncertain_threshold": m["uncertain_threshold"],
            "trained_at": m["trained_at"],
            "dataset": {
                k: m["dataset"].get(k)
                for k in ("name", "source", "rows", "fraud", "sha256", "duplicates_dropped", "splits")
            },
            "test_metrics": {
                k: m["test_metrics"][k]
                for k in (
                    "average_precision",
                    "roc_auc",
                    "precision",
                    "recall",
                    "f1",
                    "accuracy",
                    "false_positive_rate",
                    "false_negative_rate",
                    "confusion_matrix",
                )
            },
            "latency": m.get("latency"),
            "hyperparameters": m["hyperparameters"],
            "library_versions": m.get("library_versions"),
            "random_seed": m.get("random_seed"),
            "shap_output_space": m.get("shap_output_space"),
            "artifact_sha256": m.get("artifact_sha256"),
            "mlflow_run_id": m.get("mlflow_run_id"),
            "risk_policy": m.get("risk_policy"),
        }

    def registry(self) -> dict[str, Any]:
        reg = read_registry(self.models_dir)
        reg["loaded"] = self.version
        return reg

    def candidate(self, model_id: str) -> dict[str, Any]:
        if not self.metrics:
            raise ModelUnavailableError("No evaluation metrics available. Train a model first.")
        if model_id == "deployed":
            return {"id": "deployed", **self.metrics["deployed"]}
        for m in self.metrics["models"]:
            if m["id"] == model_id:
                return m
        raise NotFoundError(f"Model '{model_id}' not found in the evaluation results")
