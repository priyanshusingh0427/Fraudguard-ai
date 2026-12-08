from __future__ import annotations

import time

from fastapi import APIRouter, Request
from sqlalchemy import text

from app.api.deps import DbDep, ModelsDep, SettingsDep, StoreDep
from app.schemas.misc import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse, summary="Service, database and model status")
def health(request: Request, db: DbDep, models: ModelsDep, store: StoreDep, settings: SettingsDep) -> HealthResponse:
    try:
        db.execute(text("SELECT 1"))
        db_status = "ok"
    except Exception:  # noqa: BLE001 - health check must never raise
        db_status = "error"
    pred = models.predictor
    return HealthResponse(
        status="ok" if db_status == "ok" and pred is not None else "degraded",
        app_name=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        uptime_seconds=time.time() - request.app.state.started_at,
        database=db_status,
        model_loaded=pred is not None,
        model_version=pred.version if pred else None,
        is_demo_model=pred.is_demo if pred else None,
        model_error=models.error,
        datasets=store.available,
        default_dataset=store.default,
        github_repo_url=settings.github_repo_url,
        limits={
            "max_upload_mb": settings.max_upload_mb,
            "max_batch_rows": settings.max_batch_rows,
            "max_export_rows": settings.max_export_rows,
        },
    )
