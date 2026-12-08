"""Engine / session management. SQLite locally, PostgreSQL via DATABASE_URL in deployment."""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker

_engine: Engine | None = None
_SessionLocal: sessionmaker[Session] | None = None


def normalise_url(url: str) -> str:
    # Render/Heroku style "postgres://" URLs are not accepted by SQLAlchemy 2.
    if url.startswith("postgres://"):
        return "postgresql+psycopg2://" + url.removeprefix("postgres://")
    return url


def init_engine(url: str) -> Engine:
    global _engine, _SessionLocal
    url = normalise_url(url)
    kwargs: dict[str, object] = {"pool_pre_ping": True}
    if url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
        db_file = url.removeprefix("sqlite:///")
        if db_file and db_file != ":memory:":
            Path(db_file).parent.mkdir(parents=True, exist_ok=True)
    _engine = create_engine(url, **kwargs)
    _SessionLocal = sessionmaker(bind=_engine, autoflush=False, expire_on_commit=False)
    return _engine


def get_engine() -> Engine:
    if _engine is None:
        raise RuntimeError("Database engine not initialised")
    return _engine


def get_db() -> Iterator[Session]:
    if _SessionLocal is None:
        raise RuntimeError("Database not initialised")
    db = _SessionLocal()
    try:
        yield db
    finally:
        db.close()


def new_session() -> Session:
    if _SessionLocal is None:
        raise RuntimeError("Database not initialised")
    return _SessionLocal()
