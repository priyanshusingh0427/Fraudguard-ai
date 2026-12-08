"""FraudGuard AI — FastAPI application entry point."""

from __future__ import annotations

import logging
import sys
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

# Make the repository-level ``ml`` package importable when running from backend/.
_REPO_ROOT = Path(__file__).resolve().parents[2]
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import (
    analytics,
    dashboard,
    dataset,
    health,
    history,
    models,
    predict,
    reports,
    transactions,
)
from app.core.config import Settings, get_settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging
from app.database.migrate import upgrade_to_head
from app.database.models import ModelMetadataRecord
from app.database.session import init_engine, new_session, normalise_url
from app.services.data_service import DatasetStore
from app.services.event_service import record_event
from app.services.model_service import ModelService

logger = logging.getLogger("app")
API_PREFIX = "/api/v1"


def _sync_model_metadata(models: ModelService) -> None:
    from datetime import UTC, datetime

    with new_session() as db:
        if models.predictor is None:
            record_event(
                db,
                "warning",
                "model",
                "No trained model loaded",
                models.error or "Train a model with `python -m ml.train`.",
            )
            return
        m = models.predictor.metadata
        rec = db.get(ModelMetadataRecord, m["version"])
        if rec is None:
            rec = ModelMetadataRecord(
                version=m["version"],
                model_id=m["model_id"],
                display_name=m["display_name"],
                is_demo=bool(m.get("demo")),
                data_source=m["dataset"]["source"],
                trained_at=m["trained_at"],
                artifact_sha256=m["artifact_sha256"],
                threshold=m["threshold"],
                test_metrics={
                    k: m["test_metrics"][k] for k in ("average_precision", "roc_auc", "precision", "recall", "f1")
                },
            )
            db.add(rec)
        rec.last_loaded_at = datetime.now(UTC)
        db.commit()
        record_event(
            db,
            "success",
            "model",
            "Model loaded",
            f"{m['display_name']} ({m['version']}) is serving predictions"
            + (" — demo model trained on synthetic data." if m.get("demo") else "."),
        )


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings: Settings = app.state.settings
    init_engine(settings.database_url)
    upgrade_to_head(normalise_url(settings.database_url))
    app.state.models.load()
    app.state.store.load()
    app.state.store.attach_model(app.state.models)
    _sync_model_metadata(app.state.models)
    app.state.started_at = time.time()
    logger.info(
        "FraudGuard API ready", extra={"model_version": app.state.models.version, "datasets": app.state.store.available}
    )
    yield


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    configure_logging(settings.log_level, settings.log_json)
    app = FastAPI(
        title="FraudGuard AI API",
        description="Intelligent Transaction Risk Detection — educational credit card fraud classification API. "
        "Not suitable for autonomous financial decisions.",
        version=settings.app_version,
        lifespan=lifespan,
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url=f"{API_PREFIX}/openapi.json",
    )
    app.state.settings = settings
    app.state.started_at = time.time()
    app.state.models = ModelService(settings.models_dir, settings.model_version)
    app.state.store = DatasetStore(
        settings.kaggle_data_path, settings.synthetic_data_path, settings.load_kaggle_dataset
    )

    app.add_middleware(GZipMiddleware, minimum_size=1024)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["*"],
        expose_headers=["Content-Disposition", "X-Total-Rows"],
    )

    max_body = int(settings.max_request_body_mb * 1_048_576)

    @app.middleware("http")
    async def limit_and_log(request: Request, call_next):  # type: ignore[no-untyped-def]
        length = request.headers.get("content-length")
        if length and length.isdigit() and int(length) > max_body:
            return JSONResponse(
                status_code=413,
                content={"error": {"code": "payload_too_large", "message": "Request body too large", "details": None}},
            )
        t0 = time.perf_counter()
        response = await call_next(request)
        logger.info(
            "request",
            extra={
                "method": request.method,
                "path": request.url.path,
                "status": response.status_code,
                "duration_ms": round((time.perf_counter() - t0) * 1000, 2),
            },
        )
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    register_exception_handlers(app)
    for r in (health, dashboard, dataset, transactions, predict, models, analytics, history, reports):
        app.include_router(r.router, prefix=API_PREFIX)

    @app.get("/", include_in_schema=False)
    def root() -> dict[str, str]:
        return {"name": settings.app_name, "docs": "/docs", "health": f"{API_PREFIX}/health"}

    return app


app = create_app()
