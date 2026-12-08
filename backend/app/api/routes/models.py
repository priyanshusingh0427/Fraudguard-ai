from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from app.api.deps import ModelsDep
from app.core.errors import ModelUnavailableError

router = APIRouter(tags=["models"])


@router.get("/models", summary="Registered model versions and the loaded model")
def list_models(models: ModelsDep) -> dict[str, Any]:
    return {"loaded": models.summary(), "registry": models.registry(), "error": models.error}


@router.get("/models/metrics", summary="Full evaluation results for the loaded model version")
def model_metrics(models: ModelsDep) -> dict[str, Any]:
    if not models.metrics:
        raise ModelUnavailableError(models.error or "No evaluation metrics available. Train a model first.")
    return models.metrics


@router.get("/models/explainability", summary="Global SHAP importance for the loaded model")
def model_explainability(models: ModelsDep) -> dict[str, Any]:
    if not models.explainability:
        raise ModelUnavailableError(models.error or "No explainability artifacts available. Train a model first.")
    return models.explainability


@router.get("/models/{model_id}", summary="Evaluation details for one candidate model (or 'deployed')")
def model_detail(model_id: str, models: ModelsDep) -> dict[str, Any]:
    return models.candidate(model_id)
