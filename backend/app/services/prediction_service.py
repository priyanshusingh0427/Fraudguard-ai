"""Single and batch prediction, including safe handling of untrusted CSV uploads."""

from __future__ import annotations

import io
import time
import uuid
from datetime import UTC, datetime
from typing import Any

import numpy as np
import pandas as pd
from sqlalchemy.orm import Session

from app.core.errors import InvalidUploadError, PayloadTooLargeError
from app.database.models import BatchJob, PredictionRecord
from app.services.event_service import record_event
from app.services.model_service import ModelService
from ml.drift import psi
from ml.predict import predicted_label, risk_category
from ml.schema import FEATURES, TARGET, missing_columns


def predict_single(db: Session, models: ModelService, features: dict[str, float], explain: bool) -> dict[str, Any]:
    pred = models.require()
    X = pd.DataFrame([features])[FEATURES]
    t0 = time.perf_counter()
    prob = float(pred.predict_proba(X)[0])
    processing_ms = (time.perf_counter() - t0) * 1000
    explanation = models.explain(X) if explain else None
    label = predicted_label(prob, pred.threshold)
    risk = risk_category(prob, pred.threshold, pred.uncertain_threshold)
    top = [
        {"feature": c["feature"], "contribution": c["contribution"]}
        for c in (explanation["contributions"][:5] if explanation else [])
    ]
    rec = PredictionRecord(
        source="single",
        time_seconds=features["Time"],
        amount=features["Amount"],
        fraud_probability=prob,
        predicted_label=label,
        risk_category=risk,
        threshold=pred.threshold,
        model_version=pred.version,
        is_demo_model=pred.is_demo,
        processing_ms=processing_ms,
        top_factors=top or None,
    )
    db.add(rec)
    db.commit()
    if label == "fraud":
        record_event(
            db,
            "warning",
            "prediction",
            "High-risk transaction flagged",
            f"Prediction #{rec.id}: fraud probability {prob:.1%} (threshold {pred.threshold:.1%}).",
        )
    return {
        "prediction_id": rec.id,
        "created_at": rec.created_at,
        "fraud_probability": prob,
        "predicted_label": label,
        "risk_category": risk,
        "threshold": pred.threshold,
        "uncertain_threshold": pred.uncertain_threshold,
        "model_version": pred.version,
        "model_name": models.display_name,
        "is_demo_model": pred.is_demo,
        "processing_ms": processing_ms,
        "explanation": explanation,
    }


def parse_upload(content: bytes, filename: str, max_bytes: int, max_rows: int) -> pd.DataFrame:
    """Validate an untrusted CSV upload: extension, size, encoding, schema, types, ranges."""
    if not filename.lower().endswith(".csv"):
        raise InvalidUploadError("Only .csv files are accepted")
    if len(content) == 0:
        raise InvalidUploadError("The uploaded file is empty")
    if len(content) > max_bytes:
        raise PayloadTooLargeError(f"File exceeds the {max_bytes / 1_048_576:.1f} MB limit")
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise InvalidUploadError("File must be UTF-8 encoded CSV") from exc
    try:
        df = pd.read_csv(io.StringIO(text), nrows=max_rows + 1, dtype=str, keep_default_na=False)
    except (pd.errors.ParserError, pd.errors.EmptyDataError, ValueError) as exc:
        raise InvalidUploadError(f"Could not parse CSV: {str(exc)[:200]}") from exc
    df.columns = [str(c).strip().strip('"') for c in df.columns]
    if len(df) > max_rows:
        raise PayloadTooLargeError(f"Too many rows: the limit is {max_rows:,} rows per batch")
    if len(df) == 0:
        raise InvalidUploadError("The CSV has a header but no data rows")
    missing = missing_columns(list(df.columns))
    if missing:
        raise InvalidUploadError(
            "CSV is missing required columns", {"missing_columns": missing, "required_columns": FEATURES}
        )
    cols = FEATURES + ([TARGET] if TARGET in df.columns else [])
    out = pd.DataFrame(index=df.index)
    bad: dict[str, int] = {}
    for c in cols:
        num = pd.to_numeric(df[c].str.strip(), errors="coerce")
        n_bad = int(num.isna().sum() + np.isinf(num.fillna(0)).sum())
        if n_bad:
            bad[c] = n_bad
        out[c] = num
    if bad:
        raise InvalidUploadError("Some values are missing or not numeric", {"invalid_values_per_column": bad})
    problems = []
    if (out["Amount"] < 0).any():
        problems.append("Amount must be >= 0")
    if (out["Time"] < 0).any():
        problems.append("Time must be >= 0")
    if (out[[f"V{i}" for i in range(1, 29)]].abs() > 100).any().any():
        problems.append("V1..V28 must lie within [-100, 100]")
    if TARGET in out.columns and not out[TARGET].isin([0, 1]).all():
        problems.append("Class (optional) must be 0 or 1")
    if problems:
        raise InvalidUploadError("Invalid values in CSV", {"problems": problems})
    return out


def predict_batch(db: Session, models: ModelService, df: pd.DataFrame, filename: str) -> dict[str, Any]:
    pred = models.require()
    job_id = str(uuid.uuid4())
    t0 = time.perf_counter()
    probs = pred.predict_proba(df[FEATURES])
    processing_ms = (time.perf_counter() - t0) * 1000
    labels = np.where(probs >= pred.threshold, "fraud", "legitimate")
    risks = np.select([probs >= pred.threshold, probs >= pred.uncertain_threshold], ["high", "medium"], "low")
    has_label = TARGET in df.columns
    results = [
        {
            "row": i + 1,
            "time": float(df["Time"].iat[i]),
            "amount": float(df["Amount"].iat[i]),
            "fraud_probability": float(probs[i]),
            "predicted_label": str(labels[i]),
            "risk_category": str(risks[i]),
            "actual_class": int(df[TARGET].iat[i]) if has_label else None,
        }
        for i in range(len(df))
    ]
    summary = {
        "rows": len(df),
        "predicted_fraud": int((labels == "fraud").sum()),
        "predicted_legitimate": int((labels == "legitimate").sum()),
        "mean_probability": float(probs.mean()),
        "risk_counts": {c: int((risks == c).sum()) for c in ("low", "medium", "high")},
        "labelled_rows": len(df) if has_label else 0,
        "actual_fraud": int(df[TARGET].sum()) if has_label else None,
    }
    drift = psi(pred.metadata.get("drift_reference", {}), df[FEATURES])
    created = datetime.now(UTC)
    safe_name = filename[-255:]
    db.add(
        BatchJob(
            id=job_id,
            created_at=created,
            filename=safe_name,
            status="completed",
            rows=len(df),
            predicted_fraud=summary["predicted_fraud"],
            model_version=pred.version,
            processing_ms=processing_ms,
            summary={**summary, "drifted_features": drift.get("drifted_features", [])},
        )
    )
    db.add_all(
        [
            PredictionRecord(
                source="batch",
                batch_job_id=job_id,
                time_seconds=r["time"],
                amount=r["amount"],
                fraud_probability=r["fraud_probability"],
                predicted_label=r["predicted_label"],
                risk_category=r["risk_category"],
                threshold=pred.threshold,
                model_version=pred.version,
                is_demo_model=pred.is_demo,
                processing_ms=processing_ms / len(df),
            )
            for r in results
        ]
    )
    db.commit()
    record_event(
        db,
        "success",
        "batch",
        "Batch prediction completed",
        f"{safe_name}: {len(df):,} rows scored, {summary['predicted_fraud']:,} flagged as fraud.",
    )
    return {
        "job_id": job_id,
        "filename": safe_name,
        "created_at": created,
        "model_version": pred.version,
        "is_demo_model": pred.is_demo,
        "threshold": pred.threshold,
        "processing_ms": processing_ms,
        "summary": summary,
        "drift": drift,
        "results": results,
    }
