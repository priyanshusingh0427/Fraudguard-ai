from __future__ import annotations

from pydantic import BaseModel, Field

from app.schemas.common import PredictedLabel, RiskCategory, UTCDatetime

DISCLAIMER = (
    "Fraud probability is a model estimate, not a guarantee. FraudGuard AI is an educational "
    "prototype and must not be used for autonomous financial decisions."
)


class FeatureContribution(BaseModel):
    feature: str
    value: float
    contribution: float
    direction: str


class Explanation(BaseModel):
    base_value: float
    output_space: str = Field(..., description="'log_odds' or 'probability' — units of SHAP values")
    raw_score: float
    contributions: list[FeatureContribution]
    note: str = (
        "SHAP values describe how the model used each feature for this prediction. They are statistical "
        "associations, not causes. V1–V28 are anonymised PCA components without a known real-world meaning."
    )


class PredictionResponse(BaseModel):
    prediction_id: int | None
    created_at: UTCDatetime
    fraud_probability: float
    predicted_label: PredictedLabel
    risk_category: RiskCategory
    threshold: float
    uncertain_threshold: float
    model_version: str
    model_name: str
    is_demo_model: bool
    processing_ms: float
    explanation: Explanation | None
    disclaimer: str = DISCLAIMER


class BatchRowResult(BaseModel):
    row: int
    time: float
    amount: float
    fraud_probability: float
    predicted_label: PredictedLabel
    risk_category: RiskCategory
    actual_class: int | None = None


class DriftFeature(BaseModel):
    feature: str
    psi: float
    status: str


class DriftReport(BaseModel):
    available: bool
    reason: str | None = None
    rows: int | None = None
    features: list[DriftFeature] = []
    drifted_features: list[str] = []


class BatchSummary(BaseModel):
    rows: int
    predicted_fraud: int
    predicted_legitimate: int
    mean_probability: float
    risk_counts: dict[str, int]
    labelled_rows: int
    actual_fraud: int | None


class BatchPredictionResponse(BaseModel):
    job_id: str
    filename: str
    created_at: UTCDatetime
    model_version: str
    is_demo_model: bool
    threshold: float
    processing_ms: float
    summary: BatchSummary
    drift: DriftReport
    results: list[BatchRowResult]
    disclaimer: str = DISCLAIMER


class PredictionHistoryItem(BaseModel):
    id: int
    created_at: UTCDatetime
    source: str
    batch_job_id: str | None
    time_seconds: float
    amount: float
    fraud_probability: float
    predicted_label: PredictedLabel
    risk_category: RiskCategory
    threshold: float
    model_version: str
    is_demo_model: bool
    processing_ms: float
    top_factors: list[dict[str, object]] | None

    model_config = {"from_attributes": True}


class BatchJobItem(BaseModel):
    id: str
    created_at: UTCDatetime
    filename: str
    status: str
    rows: int
    predicted_fraud: int
    model_version: str | None
    processing_ms: float

    model_config = {"from_attributes": True}
