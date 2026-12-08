from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Query

from app.api.deps import StoreDep
from app.schemas.common import DatasetName
from app.services.analytics_service import analytics
from app.services.data_service import filter_frame

router = APIRouter(tags=["analytics"])


@router.get("/analytics", summary="Risk analytics aggregations with filters")
def get_analytics(
    store: StoreDep,
    dataset: DatasetName | None = None,
    split: Literal["all", "train", "validation", "test"] = "all",
    time_range: Literal["all", "day1", "day2", "first12h", "last12h"] = "all",
    amount_min: float | None = Query(None, ge=0),
    amount_max: float | None = Query(None, ge=0),
) -> dict[str, Any]:
    ds = store.get(dataset)
    df = filter_frame(ds.df, split=split, time_range=time_range, amount_min=amount_min, amount_max=amount_max)
    out = analytics(df)
    out["dataset"] = ds.name
    out["is_synthetic"] = ds.is_synthetic
    out["filters"] = {"split": split, "time_range": time_range, "amount_min": amount_min, "amount_max": amount_max}
    out["has_predictions"] = "probability" in ds.df.columns
    out["split_available"] = bool((ds.df["split"] != "unknown").any())
    return out
