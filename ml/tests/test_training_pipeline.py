"""End-to-end validation of the ML pipeline on synthetic data (no Kaggle download needed)."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from ml.predict import ModelIntegrityError, load_predictor
from ml.schema import FEATURES
from ml.train import run


@pytest.fixture(scope="module")
def trained(tiny_config: Path) -> dict:
    return run(profile="demo", config_path=str(tiny_config), no_mlflow=True)


def _models_dir(tiny_config: Path) -> Path:
    return tiny_config.parent / "models"


def test_artifacts_written(trained: dict, tiny_config: Path) -> None:
    d = _models_dir(tiny_config) / trained["version"]
    for f in ("model.joblib", "metadata.json", "metrics.json", "explainability.json", "splits.npz"):
        assert (d / f).exists(), f
    reg = json.loads((_models_dir(tiny_config) / "registry.json").read_text())
    assert reg["active"] == trained["version"]
    assert trained["metadata"]["demo"] is True


def test_metrics_are_real_and_bounded(trained: dict) -> None:
    m = trained["metrics"]
    ids = {r["id"] for r in m["models"]}
    assert {"logistic_regression__class_weight", "xgboost__scale_pos_weight", "isolation_forest__unsupervised"} <= ids
    for r in m["models"]:
        for k in ("precision", "recall", "f1", "roc_auc", "average_precision", "accuracy"):
            assert 0.0 <= r["test"][k] <= 1.0
        cm = r["test"]["confusion_matrix"]
        assert sum(cm.values()) == r["test"]["support"]["legitimate"] + r["test"]["support"]["fraud"]
    assert sum(r["is_best"] for r in m["models"]) == 1


def test_selection_uses_validation_not_test(trained: dict) -> None:
    sup = [r for r in trained["metrics"]["models"] if r["probabilistic"]]
    best = max(sup, key=lambda r: r["validation"]["average_precision"])
    assert trained["metrics"]["best_model_id"] == best["id"]


def test_split_indices_disjoint(trained: dict, tiny_config: Path) -> None:
    with np.load(_models_dir(tiny_config) / trained["version"] / "splits.npz") as z:
        tr, va, te = set(z["train"]), set(z["validation"]), set(z["test"])
    assert not (tr & va) and not (tr & te) and not (va & te)


def test_predictor_and_explanations(trained: dict, tiny_config: Path, synthetic_df: pd.DataFrame) -> None:
    pred = load_predictor(_models_dir(tiny_config))
    X = synthetic_df[FEATURES].head(20)
    probs = pred.predict_proba(X)
    assert probs.shape == (20,) and np.all((probs >= 0) & (probs <= 1))
    out = pred.predict(X.head(1))[0]
    assert out["predicted_label"] in ("fraud", "legitimate")

    from ml.explain import ShapExplainer

    b = pred.bundle
    exp = ShapExplainer(b["base_pipeline"], b["model_type"], b["background"])
    one = exp.explain_one(X.head(1))
    assert len(one["contributions"]) == 30
    # SHAP additivity: base value + contributions == model raw output
    assert one["raw_score"] == pytest.approx(one["base_value"] + sum(c["contribution"] for c in one["contributions"]))


def test_tampered_model_is_refused(trained: dict, tiny_config: Path) -> None:
    path = _models_dir(tiny_config) / trained["version"] / "model.joblib"
    original = path.read_bytes()
    try:
        path.write_bytes(original + b"tamper")
        with pytest.raises(ModelIntegrityError):
            load_predictor(_models_dir(tiny_config))
    finally:
        path.write_bytes(original)


def test_path_traversal_refused(tiny_config: Path) -> None:
    with pytest.raises(ModelIntegrityError):
        load_predictor(_models_dir(tiny_config), version="../../etc")
