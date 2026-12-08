"""Basic data-drift checks using the Population Stability Index (PSI).

Reference bins are derived from the training split at training time and stored in
the model metadata. PSI is only computed when enough comparison rows exist.
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

MIN_ROWS_FOR_DRIFT = 100
_EPS = 1e-4


def reference_profile(X: pd.DataFrame, features: list[str], n_bins: int = 10) -> dict[str, Any]:
    profile: dict[str, Any] = {}
    for f in features:
        edges = np.unique(np.quantile(X[f].to_numpy(dtype=float), np.linspace(0, 1, n_bins + 1)))
        if len(edges) < 3:
            continue
        inner = edges[1:-1]
        counts = np.bincount(np.searchsorted(inner, X[f].to_numpy(dtype=float), side="right"), minlength=len(inner) + 1)
        profile[f] = {"edges": inner.tolist(), "expected": (counts / counts.sum()).tolist()}
    return profile


def psi(profile: dict[str, Any], X: pd.DataFrame) -> dict[str, Any]:
    """PSI per feature. < 0.1 stable, 0.1–0.25 moderate shift, > 0.25 significant shift."""
    if len(X) < MIN_ROWS_FOR_DRIFT:
        return {
            "available": False,
            "reason": f"At least {MIN_ROWS_FOR_DRIFT} rows are needed for a drift check (got {len(X)}).",
            "features": [],
        }
    results = []
    for f, ref in profile.items():
        if f not in X.columns:
            continue
        inner = np.asarray(ref["edges"])
        expected = np.clip(np.asarray(ref["expected"]), _EPS, None)
        counts = np.bincount(np.searchsorted(inner, X[f].to_numpy(dtype=float), side="right"), minlength=len(inner) + 1)
        actual = np.clip(counts / counts.sum(), _EPS, None)
        value = float(np.sum((actual - expected) * np.log(actual / expected)))
        status = "stable" if value < 0.1 else "moderate" if value < 0.25 else "significant"
        results.append({"feature": f, "psi": round(value, 4), "status": status})
    results.sort(key=lambda r: r["psi"], reverse=True)
    return {
        "available": True,
        "rows": int(len(X)),
        "features": results,
        "drifted_features": [r["feature"] for r in results if r["status"] == "significant"],
    }
