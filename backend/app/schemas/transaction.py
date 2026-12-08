"""Transaction input/output schemas. Only the dataset's 30 anonymised features are accepted —
never card numbers, CVVs, names or any other personal data."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field, create_model

from app.schemas.common import DatasetName, PredictedLabel, RiskCategory, SplitName

PCA_LIMIT = 100.0  # PCA components in the real data lie well within +/-100

_v_fields = {
    f"V{i}": (float, Field(0.0, ge=-PCA_LIMIT, le=PCA_LIMIT, description=f"Anonymised PCA component V{i}"))
    for i in range(1, 29)
}

_TransactionBase = create_model(  # type: ignore[call-overload]
    "_TransactionBase",
    __config__=ConfigDict(extra="forbid"),
    Time=(float, Field(..., ge=0, le=10_000_000, description="Seconds elapsed since the first transaction")),
    Amount=(float, Field(..., ge=0, le=1_000_000, description="Transaction amount")),
    **_v_fields,
)


class TransactionInput(_TransactionBase):  # type: ignore[misc, valid-type]
    """All 30 model features. V1..V28 default to 0.0 (the training mean after PCA)."""

    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "example": {"Time": 406.0, "Amount": 0.0, "V1": -2.31, "V2": 1.95, "V3": -1.61, "V4": 4.0, "V14": -4.29}
        },
    )


class TransactionPrediction(BaseModel):
    fraud_probability: float
    predicted_label: PredictedLabel
    risk_category: RiskCategory


class TransactionSummary(BaseModel):
    id: str
    row: int
    dataset: DatasetName
    time: float
    amount: float
    actual_class: int | None
    split: SplitName
    prediction: TransactionPrediction | None


class TransactionDetail(TransactionSummary):
    features: dict[str, float]
    model_version: str | None
    is_demo_model: bool | None
    is_synthetic: bool
