"""Aggregations for the overview dashboard and the risk-analytics workspace.

Everything here is computed from dataset columns (Time, Amount, V1..V28, Class) or from
model scores. Nothing is invented: there are no merchants, locations or customers in the data.
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from ml.preprocessing import hour_of_day
from ml.schema import FEATURES, TARGET

AMOUNT_BINS = [0, 1, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, np.inf]
PROB_BINS = np.linspace(0, 1, 21)


def _amount_label(lo: float, hi: float) -> str:
    return f"{lo:g}+" if np.isinf(hi) else f"{lo:g}–{hi:g}"


def class_counts(df: pd.DataFrame) -> dict[str, int]:
    fraud = int(df[TARGET].sum())
    return {"total": len(df), "fraud": fraud, "legitimate": int(len(df) - fraud)}


def hourly_activity(df: pd.DataFrame) -> list[dict[str, Any]]:
    """Activity per elapsed hour since the first transaction (0..47)."""
    if df.empty:
        return []
    hours = (df["Time"] // 3600).astype(int)
    g = df.assign(hour=hours).groupby("hour")
    out = pd.DataFrame(
        {
            "total": g.size(),
            "fraud": g[TARGET].sum(),
            "amount": g["Amount"].sum(),
            "fraud_amount": g.apply(lambda x: x.loc[x[TARGET] == 1, "Amount"].sum(), include_groups=False),
        }
    ).reindex(range(int(hours.max()) + 1), fill_value=0)
    return [
        {
            "hour": int(h),
            "total": int(r.total),
            "fraud": int(r.fraud),
            "legitimate": int(r.total - r.fraud),
            "amount": round(float(r.amount), 2),
            "fraud_amount": round(float(r.fraud_amount), 2),
        }
        for h, r in out.iterrows()
    ]


def hour_of_day_profile(df: pd.DataFrame) -> list[dict[str, Any]]:
    if df.empty:
        return []
    hod = hour_of_day(df["Time"])
    g = df.assign(hod=hod).groupby("hod")
    total, fraud = g.size().reindex(range(24), fill_value=0), g[TARGET].sum().reindex(range(24), fill_value=0)
    return [
        {
            "hour": h,
            "total": int(total[h]),
            "fraud": int(fraud[h]),
            "fraud_rate": float(fraud[h] / total[h]) if total[h] else 0.0,
        }
        for h in range(24)
    ]


def amount_distribution(df: pd.DataFrame) -> list[dict[str, Any]]:
    cats = pd.cut(df["Amount"], bins=AMOUNT_BINS, right=False)
    tab = pd.crosstab(cats, df[TARGET]).reindex(columns=[0, 1], fill_value=0)
    out = []
    for interval, row in tab.iterrows():
        total = int(row[0] + row[1])
        out.append(
            {
                "bucket": _amount_label(interval.left, interval.right),
                "legitimate": int(row[0]),
                "fraud": int(row[1]),
                "fraud_rate": float(row[1] / total) if total else 0.0,
            }
        )
    return out


def box_stats(values: pd.Series) -> dict[str, float] | None:
    v = values.dropna().to_numpy(dtype=float)
    if v.size == 0:
        return None
    q1, med, q3 = np.percentile(v, [25, 50, 75])
    iqr = q3 - q1
    lo_w = float(v[v >= q1 - 1.5 * iqr].min())
    hi_w = float(v[v <= q3 + 1.5 * iqr].max())
    outliers = int(((v < lo_w) | (v > hi_w)).sum())
    return {
        "min": float(v.min()),
        "q1": float(q1),
        "median": float(med),
        "q3": float(q3),
        "max": float(v.max()),
        "whisker_low": lo_w,
        "whisker_high": hi_w,
        "mean": float(v.mean()),
        "std": float(v.std()),
        "outliers": outliers,
        "count": int(v.size),
    }


def probability_histogram(df: pd.DataFrame) -> list[dict[str, Any]] | None:
    if "probability" not in df.columns or df.empty:
        return None
    idx = np.clip(np.digitize(df["probability"].to_numpy(), PROB_BINS[1:-1]), 0, len(PROB_BINS) - 2)
    legit = np.bincount(idx[df[TARGET].to_numpy() == 0], minlength=len(PROB_BINS) - 1)
    fraud = np.bincount(idx[df[TARGET].to_numpy() == 1], minlength=len(PROB_BINS) - 1)
    return [
        {
            "bin_start": round(float(PROB_BINS[i]), 2),
            "bin_end": round(float(PROB_BINS[i + 1]), 2),
            "legitimate": int(legit[i]),
            "fraud": int(fraud[i]),
        }
        for i in range(len(PROB_BINS) - 1)
    ]


def risk_distribution(df: pd.DataFrame) -> list[dict[str, Any]] | None:
    if "risk" not in df.columns:
        return None
    out = []
    for cat in ("low", "medium", "high"):
        sub = df[df["risk"] == cat]
        out.append({"category": cat, "count": len(sub), "actual_fraud": int(sub[TARGET].sum())})
    return out


def correlations(df: pd.DataFrame, top_k: int = 12) -> dict[str, Any]:
    cols = FEATURES + [TARGET]
    sample = df[cols] if len(df) <= 100_000 else df[cols].sample(100_000, random_state=42)
    if sample[TARGET].nunique() < 2:
        corr_target = pd.Series(0.0, index=FEATURES)
    else:
        corr_target = sample[FEATURES].corrwith(sample[TARGET])
    corr_target = corr_target.fillna(0.0)
    top = list(corr_target.abs().sort_values(ascending=False).index[:top_k])
    mat = sample[top + [TARGET]].corr().fillna(0.0)
    return {
        "with_target": [{"feature": f, "correlation": round(float(corr_target[f]), 4)} for f in FEATURES],
        "matrix_features": top + [TARGET],
        "matrix": [[round(float(x), 3) for x in row] for row in mat.to_numpy()],
        "sample_rows": len(sample),
    }


def feature_comparison(df: pd.DataFrame, features: list[str]) -> list[dict[str, Any]]:
    return [
        {
            "feature": f,
            "legitimate": box_stats(df.loc[df[TARGET] == 0, f]),
            "fraud": box_stats(df.loc[df[TARGET] == 1, f]),
        }
        for f in features
    ]


def sparkline(series: list[dict[str, Any]], key: str, buckets: int = 24) -> list[float]:
    vals = [p[key] for p in series]
    if not vals:
        return []
    chunks = np.array_split(np.asarray(vals, dtype=float), min(buckets, len(vals)))
    return [round(float(c.sum()), 2) for c in chunks]


def dashboard_summary(df: pd.DataFrame) -> dict[str, Any]:
    counts = class_counts(df)
    activity = hourly_activity(df)
    recent = df.sort_values("Time", ascending=False).head(8)
    return {
        "kpis": {
            **counts,
            "fraud_rate": counts["fraud"] / counts["total"] if counts["total"] else 0.0,
            "total_amount": round(float(df["Amount"].sum()), 2),
            "fraud_amount": round(float(df.loc[df[TARGET] == 1, "Amount"].sum()), 2),
            "time_span_hours": float((df["Time"].max() - df["Time"].min()) / 3600) if len(df) else 0.0,
        },
        "sparklines": {
            "total": sparkline(activity, "total"),
            "fraud": sparkline(activity, "fraud"),
            "legitimate": sparkline(activity, "legitimate"),
            "fraud_rate": [
                round(f / t, 5) if t else 0.0
                for f, t in zip(sparkline(activity, "fraud"), sparkline(activity, "total"), strict=True)
            ],
        },
        "activity": activity,
        "amount_distribution": amount_distribution(df),
        "probability_histogram": probability_histogram(df),
        "risk_distribution": risk_distribution(df),
        "recent_index": recent.index.tolist(),
    }


def analytics(df: pd.DataFrame) -> dict[str, Any]:
    counts = class_counts(df)
    corr = correlations(df) if len(df) > 2 else None
    top_feats = (
        [c["feature"] for c in sorted(corr["with_target"], key=lambda c: -abs(c["correlation"]))[:6]] if corr else []
    )
    return {
        "counts": {**counts, "fraud_rate": counts["fraud"] / counts["total"] if counts["total"] else 0.0},
        "amount_distribution": amount_distribution(df),
        "amount_box": {
            "legitimate": box_stats(df.loc[df[TARGET] == 0, "Amount"]),
            "fraud": box_stats(df.loc[df[TARGET] == 1, "Amount"]),
        },
        "hourly_activity": hourly_activity(df),
        "hour_of_day": hour_of_day_profile(df),
        "probability_histogram": probability_histogram(df),
        "risk_distribution": risk_distribution(df),
        "correlations": corr,
        "feature_comparison": feature_comparison(df, top_feats),
        "notes": [
            "Hour of day is approximated from elapsed seconds and assumes collection started at midnight.",
            "Correlation measures linear association only and does not imply causation.",
        ],
    }
