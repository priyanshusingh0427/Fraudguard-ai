"""Feature engineering and preprocessing.

Every transformer here is fitted inside a (imbalanced-learn) ``Pipeline`` so that, during
cross-validation, scaling statistics and SMOTE resampling are learned from the training
folds only. Nothing is fitted on validation or test data.
"""

from __future__ import annotations

from typing import Final

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.preprocessing import StandardScaler

from ml.schema import FEATURES, PCA_FEATURES

SECONDS_PER_DAY: Final[int] = 86_400

ENGINEERED_FEATURES: Final[list[str]] = [
    *PCA_FEATURES,
    "amount_log",
    "time_elapsed_hours",
    "hour_sin",
    "hour_cos",
]

# Maps every engineered column back to the raw dataset column it was derived from.
# SHAP values are additive, so contributions can be summed back to raw features.
ENGINEERED_TO_RAW: Final[dict[str, str]] = {
    **{v: v for v in PCA_FEATURES},
    "amount_log": "Amount",
    "time_elapsed_hours": "Time",
    "hour_sin": "Time",
    "hour_cos": "Time",
}


class TransactionFeatureBuilder(BaseEstimator, TransformerMixin):
    """Stateless feature engineering on the raw 30 dataset columns.

    * ``Amount`` -> ``log1p(Amount)`` (heavy right tail)
    * ``Time``   -> elapsed hours + cyclical hour-of-day (``sin``/``cos``).
      The dataset only says Time is seconds since the first transaction, so the
      hour-of-day is an *approximation* that assumes the capture started at midnight.
    """

    def __init__(self, log_amount: bool = True) -> None:
        self.log_amount = log_amount

    def fit(self, X: pd.DataFrame, y: object = None) -> TransactionFeatureBuilder:
        self._check(X)
        self.n_features_in_ = len(FEATURES)
        return self

    @staticmethod
    def _check(X: pd.DataFrame) -> None:
        if not isinstance(X, pd.DataFrame):
            raise TypeError("TransactionFeatureBuilder expects a pandas DataFrame")
        missing = [c for c in FEATURES if c not in X.columns]
        if missing:
            raise ValueError(f"Missing feature columns: {missing}")

    def transform(self, X: pd.DataFrame) -> pd.DataFrame:
        self._check(X)
        out = X[PCA_FEATURES].astype(float).copy()
        amount = X["Amount"].astype(float).clip(lower=0)
        out["amount_log"] = np.log1p(amount) if self.log_amount else amount
        t = X["Time"].astype(float)
        out["time_elapsed_hours"] = t / 3600.0
        hour = (t % SECONDS_PER_DAY) / 3600.0
        out["hour_sin"] = np.sin(2 * np.pi * hour / 24.0)
        out["hour_cos"] = np.cos(2 * np.pi * hour / 24.0)
        return out[ENGINEERED_FEATURES]

    def get_feature_names_out(self, input_features: object = None) -> np.ndarray:
        return np.array(ENGINEERED_FEATURES, dtype=object)


class TransactionPreprocessor(BaseEstimator, TransformerMixin):
    """Feature engineering + standard scaling as ONE estimator.

    (imbalanced-learn pipelines do not allow nested pipelines, so the two steps are
    combined here.) The scaler is fitted on whatever data ``fit`` receives, which in
    every training path is a training split or training fold only.
    """

    def __init__(self, log_amount: bool = True) -> None:
        self.log_amount = log_amount

    def fit(self, X: pd.DataFrame, y: object = None) -> TransactionPreprocessor:
        self.builder_ = TransactionFeatureBuilder(log_amount=self.log_amount).fit(X)
        self.scaler_ = StandardScaler().fit(self.builder_.transform(X))
        self.n_features_in_ = len(FEATURES)
        return self

    def transform(self, X: pd.DataFrame) -> pd.DataFrame:
        feats = self.builder_.transform(X)
        return pd.DataFrame(self.scaler_.transform(feats), columns=ENGINEERED_FEATURES, index=X.index)

    def get_feature_names_out(self, input_features: object = None) -> np.ndarray:
        return np.array(ENGINEERED_FEATURES, dtype=object)


def build_preprocessor(log_amount: bool = True) -> TransactionPreprocessor:
    """Feature builder followed by a StandardScaler (fitted on training data only)."""
    return TransactionPreprocessor(log_amount=log_amount)


def hour_of_day(time_seconds: pd.Series | np.ndarray) -> np.ndarray:
    """Approximate hour of day (0-23) from elapsed seconds."""
    return (np.asarray(time_seconds, dtype=float) % SECONDS_PER_DAY // 3600).astype(int)
