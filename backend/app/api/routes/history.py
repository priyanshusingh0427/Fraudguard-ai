from __future__ import annotations

import math

from fastapi import APIRouter, Query
from sqlalchemy import delete, func, select

from app.api.deps import DbDep, SettingsDep
from app.core.errors import ForbiddenError
from app.database.models import BatchJob, PredictionRecord
from app.schemas.common import Message, Page
from app.schemas.misc import EventItem
from app.schemas.prediction import BatchJobItem, PredictionHistoryItem
from app.services.event_service import list_events, record_event

router = APIRouter(tags=["history"])


@router.get("/predictions/history", response_model=Page[PredictionHistoryItem], summary="Logged predictions")
def history(
    db: DbDep,
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    source: str | None = Query(None, pattern="^(single|batch)$"),
    label: str | None = Query(None, pattern="^(fraud|legitimate)$"),
) -> Page[PredictionHistoryItem]:
    q = select(PredictionRecord)
    cq = select(func.count(PredictionRecord.id))
    if source:
        q, cq = q.where(PredictionRecord.source == source), cq.where(PredictionRecord.source == source)
    if label:
        q, cq = q.where(PredictionRecord.predicted_label == label), cq.where(PredictionRecord.predicted_label == label)
    total = db.scalar(cq) or 0
    rows = db.scalars(q.order_by(PredictionRecord.id.desc()).offset((page - 1) * page_size).limit(page_size))
    return Page[PredictionHistoryItem](
        items=[PredictionHistoryItem.model_validate(r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, math.ceil(total / page_size)),
    )


@router.delete("/predictions/history", response_model=Message, summary="Delete all logged predictions")
def clear_history(db: DbDep, settings: SettingsDep) -> Message:
    if not settings.allow_history_delete:
        raise ForbiddenError("Clearing prediction history is disabled on this deployment")
    n = db.execute(delete(PredictionRecord)).rowcount
    db.execute(delete(BatchJob))
    db.commit()
    record_event(db, "info", "system", "Prediction history cleared", f"{n:,} prediction records were deleted.")
    return Message(message=f"Deleted {n} prediction records")


@router.get("/predictions/batches", response_model=list[BatchJobItem], summary="Recent batch prediction jobs")
def batches(db: DbDep, limit: int = Query(20, ge=1, le=100)) -> list[BatchJobItem]:
    return [
        BatchJobItem.model_validate(b)
        for b in db.scalars(select(BatchJob).order_by(BatchJob.created_at.desc()).limit(limit))
    ]


@router.get("/events", response_model=list[EventItem], summary="Application events (notifications)")
def events(db: DbDep, limit: int = Query(30, ge=1, le=100)) -> list[EventItem]:
    return [EventItem.model_validate(e) for e in list_events(db, limit)]
