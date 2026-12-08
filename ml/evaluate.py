"""Evaluation metrics, threshold optimisation, curves and plots."""

from __future__ import annotations

import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.calibration import calibration_curve
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)


def _downsample(xs: np.ndarray, ys: np.ndarray, extra: np.ndarray | None, n: int = 200) -> list[dict[str, float]]:
    """Reduce a curve to at most ``n`` points while preserving its shape.

    Consecutive points with the same x are collapsed to the first and last of each run
    (PR curves contain long runs at identical recall), then points are sampled evenly.
    """
    keep = [0]
    for i in range(1, len(xs)):
        if xs[i] != xs[i - 1]:
            if keep[-1] != i - 1:
                keep.append(i - 1)
            keep.append(i)
    if keep[-1] != len(xs) - 1:
        keep.append(len(xs) - 1)
    idx = np.asarray(keep)
    if len(idx) > n:
        idx = idx[np.unique(np.linspace(0, len(idx) - 1, num=n).astype(int))]
    pts = []
    for i in idx:
        p = {"x": round(float(xs[i]), 5), "y": round(float(ys[i]), 5)}
        if extra is not None and i < len(extra) and np.isfinite(extra[i]):
            p["threshold"] = round(float(extra[i]), 5)
        pts.append(p)
    return pts


def optimise_threshold(
    y_true: np.ndarray, scores: np.ndarray, objective: str = "f1", min_precision: float = 0.0
) -> dict[str, float]:
    """Pick the decision threshold maximising F1 (or F2) on validation data."""
    precision, recall, thresholds = precision_recall_curve(y_true, scores)
    precision, recall = precision[:-1], recall[:-1]  # align with thresholds
    beta = 2.0 if objective == "f2" else 1.0
    denom = beta**2 * precision + recall
    fbeta = np.divide((1 + beta**2) * precision * recall, denom, out=np.zeros_like(denom), where=denom > 0)
    if min_precision > 0:
        fbeta = np.where(precision >= min_precision, fbeta, -1)
    best = int(np.argmax(fbeta))
    return {
        "threshold": float(thresholds[best]),
        "objective": objective,
        "validation_score": float(fbeta[best]),
        "validation_precision": float(precision[best]),
        "validation_recall": float(recall[best]),
    }


def classification_metrics(
    y_true: np.ndarray, scores: np.ndarray, threshold: float, probabilistic: bool = True
) -> dict[str, Any]:
    """Threshold-dependent and threshold-free metrics for one model on one split."""
    y_true = np.asarray(y_true).astype(int)
    y_pred = (scores >= threshold).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    out: dict[str, Any] = {
        "accuracy": float(accuracy_score(y_true, y_pred)),
        "precision": float(precision_score(y_true, y_pred, zero_division=0)),
        "recall": float(recall_score(y_true, y_pred, zero_division=0)),
        "f1": float(f1_score(y_true, y_pred, zero_division=0)),
        "roc_auc": float(roc_auc_score(y_true, scores)),
        "average_precision": float(average_precision_score(y_true, scores)),
        "false_positive_rate": float(fp / (fp + tn)) if (fp + tn) else 0.0,
        "false_negative_rate": float(fn / (fn + tp)) if (fn + tp) else 0.0,
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        "threshold": float(threshold),
        "support": {"legitimate": int((y_true == 0).sum()), "fraud": int((y_true == 1).sum())},
    }
    out["brier_score"] = float(brier_score_loss(y_true, scores)) if probabilistic else None
    return out


def curves(y_true: np.ndarray, scores: np.ndarray, probabilistic: bool = True) -> dict[str, Any]:
    fpr, tpr, roc_t = roc_curve(y_true, scores)
    precision, recall, pr_t = precision_recall_curve(y_true, scores)
    out: dict[str, Any] = {
        "roc": _downsample(fpr, tpr, roc_t),
        # PR curve: x = recall, y = precision (reverse so recall increases)
        "pr": _downsample(recall[::-1], precision[::-1], np.r_[pr_t, np.nan][::-1]),
        "calibration": None,
    }
    if probabilistic:
        frac_pos, mean_pred = calibration_curve(y_true, scores, n_bins=10, strategy="uniform")
        out["calibration"] = [
            {"mean_predicted": round(float(m), 5), "fraction_positive": round(float(f), 5)}
            for m, f in zip(mean_pred, frac_pos, strict=True)
        ]
    return out


def measure_latency(
    predict_fn: Callable[[pd.DataFrame], np.ndarray], X: pd.DataFrame, n_single: int = 100
) -> dict[str, float]:
    """Median single-row latency and batch throughput (wall clock, this machine)."""
    sample = X.iloc[: min(n_single, len(X))]
    timings = []
    for i in range(len(sample)):
        row = sample.iloc[[i]]
        t0 = time.perf_counter()
        predict_fn(row)
        timings.append((time.perf_counter() - t0) * 1000)
    batch = X.iloc[: min(10_000, len(X))]
    t0 = time.perf_counter()
    predict_fn(batch)
    batch_s = time.perf_counter() - t0
    return {
        "single_median_ms": float(np.median(timings)),
        "single_p95_ms": float(np.percentile(timings, 95)),
        "batch_rows": int(len(batch)),
        "batch_ms": float(batch_s * 1000),
        "batch_rows_per_second": float(len(batch) / batch_s) if batch_s > 0 else 0.0,
    }


def save_plots(results: list[dict[str, Any]], out_dir: Path) -> list[str]:
    """Static PNG plots for the README / reports (frontend renders its own charts)."""
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    out_dir.mkdir(parents=True, exist_ok=True)
    written: list[str] = []
    plt.style.use("seaborn-v0_8-whitegrid")

    fig, axes = plt.subplots(1, 2, figsize=(12, 5))
    for r in results:
        c = r["curves"]
        axes[0].plot(
            [p["x"] for p in c["pr"]],
            [p["y"] for p in c["pr"]],
            label=f"{r['display_name']} (AP={r['test']['average_precision']:.3f})",
        )
        axes[1].plot(
            [p["x"] for p in c["roc"]],
            [p["y"] for p in c["roc"]],
            label=f"{r['display_name']} (AUC={r['test']['roc_auc']:.3f})",
        )
    axes[0].set(xlabel="Recall", ylabel="Precision", title="Precision-Recall (test set)")
    axes[1].plot([0, 1], [0, 1], "k--", lw=0.8)
    axes[1].set(xlabel="False positive rate", ylabel="True positive rate", title="ROC (test set)")
    for ax in axes:
        ax.legend(fontsize=7, loc="best")
    fig.tight_layout()
    path = out_dir / "pr_roc_curves.png"
    fig.savefig(path, dpi=130)
    plt.close(fig)
    written.append(path.name)

    best = next((r for r in results if r.get("is_best")), results[0])
    cm = best["test"]["confusion_matrix"]
    fig, ax = plt.subplots(figsize=(4.5, 4))
    mat = np.array([[cm["tn"], cm["fp"]], [cm["fn"], cm["tp"]]])
    ax.imshow(mat, cmap="Blues")
    for (i, j), v in np.ndenumerate(mat):
        ax.text(j, i, f"{v:,}", ha="center", va="center", color="black", fontsize=11)
    ax.set_xticks([0, 1], ["Pred. legit", "Pred. fraud"])
    ax.set_yticks([0, 1], ["Actual legit", "Actual fraud"])
    ax.set_title(f"Confusion matrix — {best['display_name']}")
    fig.tight_layout()
    path = out_dir / "confusion_matrix_best.png"
    fig.savefig(path, dpi=130)
    plt.close(fig)
    written.append(path.name)
    return written
