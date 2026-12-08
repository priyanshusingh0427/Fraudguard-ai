from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from ml.data import (
    DatasetNotFoundError,
    DatasetValidationError,
    load_dataset,
    split_dataset,
    validate_dataframe,
)
from ml.schema import ALL_COLUMNS, FEATURES


def test_synthetic_schema_and_labels(synthetic_df: pd.DataFrame) -> None:
    for col in ALL_COLUMNS:
        assert col in synthetic_df.columns
    assert (synthetic_df["Source"] == "synthetic").all()
    assert synthetic_df["TransactionId"].str.startswith("SYN-").all()
    assert set(synthetic_df["Class"].unique()) == {0, 1}
    assert (synthetic_df["Amount"] >= 0).all()


def test_synthetic_is_reproducible() -> None:
    from ml.data import generate_synthetic_transactions

    a = generate_synthetic_transactions(200, seed=3)
    b = generate_synthetic_transactions(200, seed=3)
    pd.testing.assert_frame_equal(a, b)


def test_validation_detects_problems(synthetic_df: pd.DataFrame) -> None:
    bad = synthetic_df.drop(columns=["V3"]).copy()
    bad.loc[0, "Amount"] = -5
    report = validate_dataframe(bad)
    assert not report.ok
    assert "V3" in report.missing_columns
    assert report.negative_amounts == 1


def test_validation_flags_invalid_labels(synthetic_df: pd.DataFrame) -> None:
    bad = synthetic_df.copy()
    bad.loc[0, "Class"] = 2
    assert validate_dataframe(bad).invalid_labels == 1


def test_missing_file_has_helpful_message(tmp_path) -> None:
    with pytest.raises(DatasetNotFoundError, match="kaggle.com"):
        load_dataset(tmp_path / "nope.csv")


def test_invalid_file_rejected(tmp_path) -> None:
    p = tmp_path / "bad.csv"
    p.write_text("a,b\n1,2\n")
    with pytest.raises(DatasetValidationError):
        load_dataset(p)


def test_split_is_stratified_disjoint_and_deduplicated(synthetic_df: pd.DataFrame) -> None:
    df = pd.concat([synthetic_df, synthetic_df.iloc[:50]], ignore_index=True)  # inject 50 duplicates
    s = split_dataset(df, test_size=0.2, validation_size=0.2, seed=0)
    assert s.dropped_duplicates == 50
    idx = [set(s.X_train.index), set(s.X_val.index), set(s.X_test.index)]
    assert not (idx[0] & idx[1]) and not (idx[0] & idx[2]) and not (idx[1] & idx[2])
    # No identical feature rows shared between train and test (leakage check).
    train_rows = set(map(tuple, s.X_train[FEATURES].round(8).to_numpy()))
    test_rows = set(map(tuple, s.X_test[FEATURES].round(8).to_numpy()))
    assert not (train_rows & test_rows)
    rates = [y.mean() for y in (s.y_train, s.y_val, s.y_test)]
    assert np.ptp(rates) < 0.01
    assert abs(len(s.y_test) / (len(df) - 50) - 0.2) < 0.01
