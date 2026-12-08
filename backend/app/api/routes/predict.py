from __future__ import annotations

import pandas as pd
from fastapi import APIRouter, File, Query, UploadFile

from app.api.deps import DbDep, ModelsDep, SettingsDep
from app.core.errors import ModelUnavailableError
from app.schemas.prediction import (
    BatchPredictionResponse,
    Explanation,
    PredictionResponse,
)
from app.schemas.transaction import TransactionInput
from app.services import prediction_service as svc
from ml.schema import FEATURES

router = APIRouter(tags=["prediction"])


@router.post("/predict", response_model=PredictionResponse, summary="Score one transaction (30 features)")
def predict(
    payload: TransactionInput,
    db: DbDep,
    models: ModelsDep,
    explain: bool = Query(True, description="Include SHAP feature contributions"),
) -> PredictionResponse:
    return PredictionResponse(**svc.predict_single(db, models, payload.model_dump(), explain))


@router.post("/predict/batch", response_model=BatchPredictionResponse, summary="Score a CSV of transactions")
async def predict_batch(
    db: DbDep,
    models: ModelsDep,
    settings: SettingsDep,
    file: UploadFile = File(..., description="CSV with Time, V1..V28, Amount [, Class]"),
) -> BatchPredictionResponse:
    models.require()
    max_bytes = int(settings.max_upload_mb * 1_048_576)
    content = await file.read(max_bytes + 1)
    df = svc.parse_upload(content, file.filename or "upload.csv", max_bytes, settings.max_batch_rows)
    return BatchPredictionResponse(**svc.predict_batch(db, models, df, file.filename or "upload.csv"))


@router.post("/explain", response_model=Explanation, summary="SHAP explanation for one transaction")
def explain(payload: TransactionInput, models: ModelsDep, top_k: int = Query(30, ge=1, le=30)) -> Explanation:
    models.require()
    X = pd.DataFrame([payload.model_dump()])[FEATURES]
    out = models.explain(X, top_k=top_k)
    if out is None:
        raise ModelUnavailableError("SHAP explanations are not available for the loaded model")
    return Explanation(**out)
