"""SHAP explanations mapped back to the 30 raw dataset features.

SHAP values are computed for the *base* (uncalibrated) model on the engineered,
scaled features, then summed back to the raw column they came from (e.g. ``hour_sin``,
``hour_cos`` and ``time_elapsed_hours`` all come from ``Time``). Because SHAP values
are additive, this aggregation is exact.

Important: SHAP describes how the model uses each feature. It does not prove that a
feature *causes* fraud, and V1..V28 are anonymised PCA components with no disclosed
real-world meaning.
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from ml.preprocessing import ENGINEERED_FEATURES, ENGINEERED_TO_RAW
from ml.schema import FEATURES

TREE_MODELS = {"xgboost", "random_forest", "decision_tree"}
LINEAR_MODELS = {"logistic_regression"}


class ShapExplainer:
    """Thin wrapper that builds the right SHAP explainer for the trained model type."""

    def __init__(self, base_pipeline: Any, model_type: str, background: pd.DataFrame | None = None) -> None:
        import shap  # imported lazily: shap is heavy

        self.model_type = model_type
        self.preprocess = base_pipeline.named_steps["preprocess"]
        self.model = base_pipeline.named_steps["model"]
        if model_type in TREE_MODELS:
            self._explainer = shap.TreeExplainer(self.model)
            # XGBoost explains log-odds; sklearn forests/trees explain class probability.
            self.output_space = "log_odds" if model_type == "xgboost" else "probability"
        elif model_type in LINEAR_MODELS:
            if background is None:
                raise ValueError("Linear explainer needs a background sample")
            bg = self.preprocess.transform(background)
            self._explainer = shap.LinearExplainer(self.model, bg)
            self.output_space = "log_odds"
        else:
            raise ValueError(f"SHAP explanations not supported for model type '{model_type}'")

    def _raw_values(self, X: pd.DataFrame) -> tuple[np.ndarray, float, pd.DataFrame]:
        Xt = self.preprocess.transform(X[FEATURES])
        values = self._explainer.shap_values(Xt)
        base = self._explainer.expected_value
        if isinstance(values, list):  # older SHAP API for classifiers: one array per class
            values = values[1]
        values = np.asarray(values)
        if values.ndim == 3:  # (n, features, classes)
            values = values[:, :, 1]
        base_arr = np.atleast_1d(np.asarray(base, dtype=float))
        base_value = float(base_arr[1] if base_arr.size > 1 else base_arr[0])
        return values, base_value, Xt

    def explain(self, X: pd.DataFrame) -> tuple[pd.DataFrame, float]:
        """Return per-row contributions aggregated to raw features, plus the base value."""
        values, base_value, _ = self._raw_values(X)
        eng = pd.DataFrame(values, columns=ENGINEERED_FEATURES, index=X.index)
        raw = eng.T.groupby(pd.Series(ENGINEERED_TO_RAW)).sum().T
        return raw[FEATURES], base_value

    def explain_one(self, x: pd.DataFrame, top_k: int = 30) -> dict[str, Any]:
        contrib, base_value = self.explain(x.iloc[[0]])
        row = contrib.iloc[0]
        order = row.abs().sort_values(ascending=False).index[:top_k]
        items = [
            {
                "feature": f,
                "value": float(x.iloc[0][f]),
                "contribution": float(row[f]),
                "direction": "increases_risk" if row[f] > 0 else "decreases_risk",
            }
            for f in order
        ]
        return {
            "base_value": base_value,
            "output_space": self.output_space,
            "raw_score": float(base_value + row.sum()),
            "contributions": items,
        }

    def global_summary(
        self, X: pd.DataFrame, top_k: int = 15, points_per_feature: int = 250, seed: int = 42
    ) -> dict[str, Any]:
        """Mean |SHAP| importance plus a down-sampled beeswarm (feature value vs SHAP)."""
        contrib, base_value = self.explain(X)
        importance = contrib.abs().mean().sort_values(ascending=False)
        mean_signed = contrib.mean()
        top = list(importance.index[:top_k])
        rng = np.random.default_rng(seed)
        idx = rng.choice(len(X), size=min(points_per_feature, len(X)), replace=False)
        beeswarm = []
        for f in top:
            vals = X[f].to_numpy()[idx]
            lo, hi = np.percentile(X[f], 2), np.percentile(X[f], 98)
            norm = np.clip((vals - lo) / (hi - lo), 0, 1) if hi > lo else np.full_like(vals, 0.5)
            beeswarm.append(
                {
                    "feature": f,
                    "points": [
                        {"shap": round(float(s), 5), "value": round(float(v), 4), "normalized": round(float(n), 3)}
                        for s, v, n in zip(contrib[f].to_numpy()[idx], vals, norm, strict=True)
                    ],
                }
            )
        return {
            "base_value": base_value,
            "output_space": self.output_space,
            "sample_size": int(len(X)),
            "importance": [
                {"feature": f, "mean_abs_shap": float(importance[f]), "mean_shap": float(mean_signed[f])}
                for f in importance.index
            ],
            "beeswarm": beeswarm,
        }
