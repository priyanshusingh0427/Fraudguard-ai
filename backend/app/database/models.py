"""SQLAlchemy ORM models.

Privacy: the dataset contains no card numbers or personal data, and the API never
asks for any. Prediction history stores only Time, Amount, the model output and a
short explanation summary — not the full feature vector.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from sqlalchemy import JSON, DateTime, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


def _now() -> datetime:
    return datetime.now(UTC)


class PredictionRecord(Base):
    __tablename__ = "prediction_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, index=True)
    source: Mapped[str] = mapped_column(String(20), index=True)  # single | batch
    batch_job_id: Mapped[str | None] = mapped_column(String(36), index=True, nullable=True)
    time_seconds: Mapped[float] = mapped_column(Float)
    amount: Mapped[float] = mapped_column(Float)
    fraud_probability: Mapped[float] = mapped_column(Float)
    predicted_label: Mapped[str] = mapped_column(String(16), index=True)
    risk_category: Mapped[str] = mapped_column(String(10), index=True)
    threshold: Mapped[float] = mapped_column(Float)
    model_version: Mapped[str] = mapped_column(String(120))
    is_demo_model: Mapped[bool] = mapped_column(default=False)
    processing_ms: Mapped[float] = mapped_column(Float)
    top_factors: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON, nullable=True)


class BatchJob(Base):
    __tablename__ = "batch_jobs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, index=True)
    filename: Mapped[str] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(20))  # completed | failed
    rows: Mapped[int] = mapped_column(Integer, default=0)
    predicted_fraud: Mapped[int] = mapped_column(Integer, default=0)
    model_version: Mapped[str | None] = mapped_column(String(120), nullable=True)
    processing_ms: Mapped[float] = mapped_column(Float, default=0.0)
    summary: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)


class ModelMetadataRecord(Base):
    __tablename__ = "model_metadata"

    version: Mapped[str] = mapped_column(String(120), primary_key=True)
    model_id: Mapped[str] = mapped_column(String(80))
    display_name: Mapped[str] = mapped_column(String(200))
    is_demo: Mapped[bool] = mapped_column(default=False)
    data_source: Mapped[str] = mapped_column(String(20))
    trained_at: Mapped[str] = mapped_column(String(40))
    artifact_sha256: Mapped[str] = mapped_column(String(64))
    threshold: Mapped[float] = mapped_column(Float)
    test_metrics: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    first_loaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    last_loaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class GeneratedReport(Base):
    __tablename__ = "reports"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, index=True)
    report_type: Mapped[str] = mapped_column(String(40), index=True)
    title: Mapped[str] = mapped_column(String(200))
    dataset: Mapped[str] = mapped_column(String(20))
    model_version: Mapped[str | None] = mapped_column(String(120), nullable=True)
    content: Mapped[dict[str, Any]] = mapped_column(JSON)


class AppEvent(Base):
    __tablename__ = "app_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, index=True)
    level: Mapped[str] = mapped_column(String(10))  # info | success | warning | error
    category: Mapped[str] = mapped_column(String(30))  # model | prediction | batch | report | system
    title: Mapped[str] = mapped_column(String(200))
    message: Mapped[str] = mapped_column(Text)
