from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter
from sqlalchemy import select

from app.api.deps import DbDep, ModelsDep, StoreDep
from app.database.models import PredictionRecord
from app.schemas.common import DatasetName
from app.services.analytics_service import dashboard_summary
from app.services.data_service import filter_frame, row_to_summary

router = APIRouter(tags=["dashboard"])

TimeRange = Literal["all", "day1", "day2", "first12h", "last12h"]


@router.get("/dashboard/summary", summary="KPIs, charts and widgets for the overview dashboard")
def summary(
    store: StoreDep, models: ModelsDep, db: DbDep, dataset: DatasetName | None = None, time_range: TimeRange = "all"
) -> dict[str, Any]:
    ds = store.get(dataset)
    df = filter_frame(ds.df, time_range=time_range)
    out = dashboard_summary(df)
    recent_idx = out.pop("recent_index")
    out["recent_transactions"] = [row_to_summary(ds, ds.df.loc[i]) for i in recent_idx]
    out["dataset"] = store.info(ds.name)
    out["time_range"] = time_range
    out["model"] = models.summary()
    history = db.scalars(select(PredictionRecord).order_by(PredictionRecord.id.desc()).limit(6))
    out["recent_predictions"] = [
        {
            "id": r.id,
            "created_at": r.created_at,
            "source": r.source,
            "amount": r.amount,
            "fraud_probability": r.fraud_probability,
            "predicted_label": r.predicted_label,
            "risk_category": r.risk_category,
            "model_version": r.model_version,
        }
        for r in history
    ]
    return out
