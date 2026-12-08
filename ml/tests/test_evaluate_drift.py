from __future__ import annotations

import numpy as np
import pandas as pd

from ml.drift import psi, reference_profile
from ml.evaluate import classification_metrics, optimise_threshold
from ml.predict import predicted_label, risk_category


def test_threshold_optimisation_finds_separating_point() -> None:
    y = np.array([0] * 90 + [1] * 10)
    scores = np.r_[np.linspace(0, 0.4, 90), np.linspace(0.6, 1.0, 10)]
    out = optimise_threshold(y, scores)
    assert 0.4 < out["threshold"] <= 0.6
    assert out["validation_score"] == 1.0


def test_classification_metrics_confusion_matrix() -> None:
    y = np.array([0, 0, 1, 1])
    s = np.array([0.1, 0.8, 0.9, 0.2])
    m = classification_metrics(y, s, threshold=0.5)
    assert m["confusion_matrix"] == {"tn": 1, "fp": 1, "fn": 1, "tp": 1}
    assert m["false_positive_rate"] == 0.5 and m["false_negative_rate"] == 0.5


def test_risk_category_policy() -> None:
    assert risk_category(0.9, 0.5, 0.25) == "high"
    assert risk_category(0.3, 0.5, 0.25) == "medium"
    assert risk_category(0.1, 0.5, 0.25) == "low"
    assert predicted_label(0.5, 0.5) == "fraud"


def test_psi_detects_shift() -> None:
    rng = np.random.default_rng(0)
    ref = pd.DataFrame({"a": rng.normal(0, 1, 5000)})
    prof = reference_profile(ref, ["a"])
    same = psi(prof, pd.DataFrame({"a": rng.normal(0, 1, 2000)}))
    shifted = psi(prof, pd.DataFrame({"a": rng.normal(2, 1, 2000)}))
    assert same["features"][0]["status"] == "stable"
    assert shifted["features"][0]["status"] == "significant"
    assert psi(prof, pd.DataFrame({"a": [0.0] * 10}))["available"] is False
