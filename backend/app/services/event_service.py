from __future__ import annotations

import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.models import AppEvent

logger = logging.getLogger("app.events")


def record_event(db: Session, level: str, category: str, title: str, message: str) -> AppEvent:
    ev = AppEvent(level=level, category=category, title=title[:200], message=message)
    db.add(ev)
    db.commit()
    logger.info(title, extra={"event_category": category, "event_level": level})
    return ev


def list_events(db: Session, limit: int = 30) -> list[AppEvent]:
    return list(db.scalars(select(AppEvent).order_by(AppEvent.id.desc()).limit(limit)))
