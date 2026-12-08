from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated, Generic, Literal, TypeVar

from pydantic import AfterValidator, BaseModel, Field

T = TypeVar("T")

DatasetName = Literal["kaggle", "synthetic"]
RiskCategory = Literal["low", "medium", "high"]
PredictedLabel = Literal["fraud", "legitimate"]
SplitName = Literal["train", "validation", "test", "excluded_duplicate", "unknown"]


class Page(BaseModel, Generic[T]):  # noqa: UP046 - pydantic generic model
    items: list[T]
    total: int
    page: int
    page_size: int
    pages: int


class ErrorBody(BaseModel):
    code: str
    message: str
    details: object | None = None


class ErrorResponse(BaseModel):
    error: ErrorBody


class Message(BaseModel):
    message: str = Field(..., examples=["ok"])


def _ensure_utc(value: datetime) -> datetime:
    """SQLite drops timezone info; all stored timestamps are UTC."""
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value


UTCDatetime = Annotated[datetime, AfterValidator(_ensure_utc)]
