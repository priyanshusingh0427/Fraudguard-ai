from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

from app.schemas.common import DatasetName, UTCDatetime

ReportType = Literal["dataset_summary", "prediction_analysis", "model_evaluation"]


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    app_name: str
    version: str
    environment: str
    uptime_seconds: float
    database: Literal["ok", "error"]
    model_loaded: bool
    model_version: str | None
    is_demo_model: bool | None
    model_error: str | None
    datasets: list[DatasetName]
    default_dataset: DatasetName
    github_repo_url: str | None
    limits: dict[str, float]


class EventItem(BaseModel):
    id: int
    created_at: UTCDatetime
    level: str
    category: str
    title: str
    message: str

    model_config = {"from_attributes": True}


class ReportRequest(BaseModel):
    report_type: ReportType
    dataset: DatasetName | None = None


class ReportItem(BaseModel):
    id: str
    created_at: UTCDatetime
    report_type: str
    title: str
    dataset: str
    model_version: str | None

    model_config = {"from_attributes": True}


class ReportDetail(ReportItem):
    content: dict[str, Any]


class SampleTransaction(BaseModel):
    dataset: DatasetName
    transaction_id: str
    is_synthetic: bool
    actual_class: int
    features: dict[str, float] = Field(..., description="Time, V1..V28, Amount")
