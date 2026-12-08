"""Dataset schema for the Kaggle "Credit Card Fraud Detection" dataset (mlg-ulb)."""

from __future__ import annotations

from typing import Final

PCA_FEATURES: Final[list[str]] = [f"V{i}" for i in range(1, 29)]
FEATURES: Final[list[str]] = ["Time", *PCA_FEATURES, "Amount"]
TARGET: Final[str] = "Class"
ALL_COLUMNS: Final[list[str]] = [*FEATURES, TARGET]

# Reference facts about the original dataset (used for validation messages and docs only).
EXPECTED_ROWS: Final[int] = 284_807
EXPECTED_FRAUD: Final[int] = 492
MAX_TIME_SECONDS: Final[float] = 172_792.0  # ~48 hours of transactions

FEATURE_DESCRIPTIONS: Final[dict[str, str]] = {
    "Time": "Seconds elapsed between this transaction and the first transaction in the dataset.",
    "Amount": "Transaction amount (currency not specified in the dataset).",
    **{
        v: f"{v}: anonymised principal component produced by PCA. Its real-world meaning is not disclosed."
        for v in PCA_FEATURES
    },
}


def missing_columns(columns: list[str] | tuple[str, ...], required: list[str] | None = None) -> list[str]:
    """Return required columns that are absent from ``columns``."""
    required = required if required is not None else FEATURES
    present = set(columns)
    return [c for c in required if c not in present]
