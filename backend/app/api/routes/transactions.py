from __future__ import annotations

import io
import math
from typing import Literal

import pandas as pd
from fastapi import APIRouter, Query
from fastapi.responses import StreamingResponse

from app.api.deps import ModelsDep, SettingsDep, StoreDep
from app.schemas.common import DatasetName, Page
from app.schemas.transaction import TransactionDetail, TransactionSummary
from app.services.data_service import filter_frame, row_to_summary
from ml.schema import FEATURES, TARGET

router = APIRouter(tags=["transactions"])

SortField = Literal["id", "time", "amount", "probability"]
_SORT_COLS = {"id": "row", "time": "Time", "amount": "Amount", "probability": "probability"}


def _filtered(
    store,
    dataset,
    search,
    actual,
    predicted,
    risk,
    split,
    amount_min,
    amount_max,
    prob_min,
    prob_max,
    time_range,
    sort_by,
    sort_dir,
):
    ds = store.get(dataset)
    df = filter_frame(
        ds.df,
        search=search,
        actual=actual,
        predicted=predicted,
        risk=risk,
        split=split,
        amount_min=amount_min,
        amount_max=amount_max,
        prob_min=prob_min,
        prob_max=prob_max,
        time_range=time_range,
    )
    col = _SORT_COLS[sort_by]
    if col == "probability" and "probability" not in df.columns:
        col = "row"
    asc = sort_dir == "asc"
    df = df.sort_index(ascending=asc) if col == "row" else df.sort_values(col, ascending=asc, kind="stable")
    return ds, df


@router.get("/transactions", response_model=Page[TransactionSummary], summary="Search, filter and page transactions")
def list_transactions(
    store: StoreDep,
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    dataset: DatasetName | None = None,
    search: str | None = Query(None, max_length=40),
    actual: Literal["fraud", "legitimate"] | None = None,
    predicted: Literal["fraud", "legitimate"] | None = None,
    risk: Literal["low", "medium", "high"] | None = None,
    split: Literal["all", "train", "validation", "test", "excluded_duplicate"] | None = None,
    amount_min: float | None = Query(None, ge=0),
    amount_max: float | None = Query(None, ge=0),
    prob_min: float | None = Query(None, ge=0, le=1),
    prob_max: float | None = Query(None, ge=0, le=1),
    time_range: Literal["all", "day1", "day2", "first12h", "last12h"] = "all",
    sort_by: SortField = "time",
    sort_dir: Literal["asc", "desc"] = "desc",
) -> Page[TransactionSummary]:
    ds, df = _filtered(
        store,
        dataset,
        search,
        actual,
        predicted,
        risk,
        split,
        amount_min,
        amount_max,
        prob_min,
        prob_max,
        time_range,
        sort_by,
        sort_dir,
    )
    total = len(df)
    pages = max(1, math.ceil(total / page_size))
    chunk = df.iloc[(page - 1) * page_size : page * page_size]
    items = [TransactionSummary(**row_to_summary(ds, r)) for _, r in chunk.iterrows()]
    return Page[TransactionSummary](items=items, total=total, page=page, page_size=page_size, pages=pages)


@router.get("/transactions/export", summary="Export filtered transactions as CSV")
def export_transactions(
    store: StoreDep,
    settings: SettingsDep,
    dataset: DatasetName | None = None,
    search: str | None = Query(None, max_length=40),
    actual: Literal["fraud", "legitimate"] | None = None,
    predicted: Literal["fraud", "legitimate"] | None = None,
    risk: Literal["low", "medium", "high"] | None = None,
    split: Literal["all", "train", "validation", "test", "excluded_duplicate"] | None = None,
    amount_min: float | None = Query(None, ge=0),
    amount_max: float | None = Query(None, ge=0),
    prob_min: float | None = Query(None, ge=0, le=1),
    prob_max: float | None = Query(None, ge=0, le=1),
    time_range: Literal["all", "day1", "day2", "first12h", "last12h"] = "all",
    sort_by: SortField = "time",
    sort_dir: Literal["asc", "desc"] = "desc",
) -> StreamingResponse:
    ds, df = _filtered(
        store,
        dataset,
        search,
        actual,
        predicted,
        risk,
        split,
        amount_min,
        amount_max,
        prob_min,
        prob_max,
        time_range,
        sort_by,
        sort_dir,
    )
    df = df.head(settings.max_export_rows)
    cols = ["id", "split", *FEATURES, TARGET] + [c for c in ("probability", "predicted", "risk") if c in df.columns]
    out = df[cols].rename(
        columns={
            TARGET: "actual_class",
            "probability": "fraud_probability",
            "predicted": "predicted_label",
            "risk": "risk_category",
        }
    )
    out.insert(1, "dataset", ds.name)
    buf = io.StringIO()
    out.to_csv(buf, index=False, float_format="%.6g")
    name = f"fraudguard_transactions_{ds.name}.csv"
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{name}"', "X-Total-Rows": str(len(out))},
    )


@router.get("/transactions/{transaction_id}", response_model=TransactionDetail, summary="One transaction with features")
def get_transaction(transaction_id: str, store: StoreDep, models: ModelsDep) -> TransactionDetail:
    ds, row = store.find(transaction_id)
    base = row_to_summary(ds, row)
    return TransactionDetail(
        **base,
        features={f: float(row[f]) for f in FEATURES},
        model_version=ds.scored_with,
        is_demo_model=models.predictor.is_demo if models.predictor and ds.scored_with else None,
        is_synthetic=ds.is_synthetic,
    )


__all__ = ["pd", "router"]
