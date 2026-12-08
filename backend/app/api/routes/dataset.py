from __future__ import annotations

import io
from typing import Any, Literal

import numpy as np
from fastapi import APIRouter, Query
from fastapi.responses import StreamingResponse

from app.api.deps import StoreDep
from app.schemas.common import DatasetName
from app.schemas.misc import SampleTransaction
from ml.data import generate_synthetic_transactions
from ml.schema import FEATURE_DESCRIPTIONS, FEATURES, TARGET

router = APIRouter(tags=["dataset"])


@router.get("/dataset/info", summary="Available datasets, validation report and statistics")
def dataset_info(store: StoreDep) -> dict[str, Any]:
    return {
        "default": store.default,
        "datasets": [store.info(n) for n in store.available],
        "unavailable": store.errors,
        "feature_descriptions": FEATURE_DESCRIPTIONS,
        "download_instructions": "Download creditcard.csv from https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud "
        "and save it as data/raw/creditcard.csv, then restart the API.",
    }


@router.get(
    "/samples/transaction",
    response_model=SampleTransaction,
    summary="A sample transaction from the selected dataset (for the prediction form)",
)
def sample_transaction(
    store: StoreDep,
    dataset: DatasetName | None = None,
    label: Literal["fraud", "legitimate", "any"] = "any",
    seed: int | None = Query(None, ge=0, le=2**31),
) -> SampleTransaction:
    ds = store.get(dataset)
    df = ds.df
    if label != "any":
        df = df[df[TARGET] == (1 if label == "fraud" else 0)]
    rng = np.random.default_rng(seed)
    row = df.iloc[int(rng.integers(0, len(df)))]
    return SampleTransaction(
        dataset=ds.name,
        transaction_id=row["id"],
        is_synthetic=ds.is_synthetic,
        actual_class=int(row[TARGET]),
        features={f: float(row[f]) for f in FEATURES},
    )


@router.get("/samples/template.csv", summary="Download a CSV template (synthetic rows)")
def csv_template(rows: int = Query(10, ge=1, le=500)) -> StreamingResponse:
    df = generate_synthetic_transactions(n_rows=max(rows, 50), fraud_rate=0.1, seed=7).head(rows)
    buf = io.StringIO()
    df[FEATURES].to_csv(buf, index=False)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="fraudguard_batch_template.csv"'},
    )
