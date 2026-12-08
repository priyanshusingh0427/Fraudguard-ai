from __future__ import annotations

import numpy as np
import pandas as pd
import pytest
from sklearn.model_selection import cross_val_score

from ml.data import split_dataset
from ml.models import build_pipeline
from ml.preprocessing import ENGINEERED_FEATURES, TransactionFeatureBuilder, TransactionPreprocessor, hour_of_day
from ml.schema import FEATURES


def test_feature_builder_outputs(synthetic_df: pd.DataFrame) -> None:
    out = TransactionFeatureBuilder().fit_transform(synthetic_df[FEATURES])
    assert list(out.columns) == ENGINEERED_FEATURES
    assert np.allclose(out["amount_log"], np.log1p(synthetic_df["Amount"]))
    assert out[["hour_sin", "hour_cos"]].abs().max().max() <= 1.0 + 1e-9


def test_feature_builder_rejects_missing_columns(synthetic_df: pd.DataFrame) -> None:
    with pytest.raises(ValueError, match="Missing feature columns"):
        TransactionFeatureBuilder().fit(synthetic_df[FEATURES].drop(columns=["Amount"]))


def test_hour_of_day() -> None:
    assert list(hour_of_day(np.array([0, 3599, 3600, 86_400 + 7200]))) == [0, 0, 1, 2]


def test_scaler_is_fitted_on_training_data_only(synthetic_df: pd.DataFrame) -> None:
    s = split_dataset(synthetic_df, 0.2, 0.2, seed=0)
    pre = TransactionPreprocessor().fit(s.X_train)
    train_feats = TransactionFeatureBuilder().transform(s.X_train)
    np.testing.assert_allclose(pre.scaler_.mean_, train_feats.mean().to_numpy())
    full_feats = TransactionFeatureBuilder().transform(synthetic_df[FEATURES])
    assert not np.allclose(pre.scaler_.mean_, full_feats.mean().to_numpy())


def test_smote_only_applies_during_fit(synthetic_df: pd.DataFrame) -> None:
    s = split_dataset(synthetic_df, 0.2, 0.2, seed=0)
    pipe = build_pipeline("logistic_regression", "smote", seed=0)
    pipe.fit(s.X_train, s.y_train)
    # Predictions are made for every input row: the sampler is skipped at predict time.
    assert pipe.predict_proba(s.X_test).shape == (len(s.X_test), 2)
    # Cross-validation runs SMOTE inside each training fold only.
    scores = cross_val_score(pipe, s.X_train, s.y_train, cv=3, scoring="average_precision")
    assert np.all((scores >= 0) & (scores <= 1))


def test_invalid_strategy_combinations() -> None:
    with pytest.raises(ValueError):
        build_pipeline("xgboost", "class_weight", seed=0)
    with pytest.raises(ValueError):
        build_pipeline("random_forest", "scale_pos_weight", seed=0)
