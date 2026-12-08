"""End-to-end training pipeline.

    python -m ml.train                  # real Kaggle dataset (data/raw/creditcard.csv)
    python -m ml.train --profile demo   # fast run on clearly labelled synthetic data

Pipeline: ingestion -> validation -> split -> per-candidate CV tuning (train split only)
-> model selection on validation AP -> calibration -> threshold on validation
-> single final evaluation on the untouched test split -> SHAP -> artifacts + registry.
"""

from __future__ import annotations

import argparse
import json
import logging
import platform
import shutil
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import IsolationForest
from sklearn.metrics import brier_score_loss
from sklearn.model_selection import RandomizedSearchCV, StratifiedKFold

from ml import __version__ as ml_version
from ml.config import load_config, resolve
from ml.data import (
    DataSplits,
    file_sha256,
    generate_synthetic_transactions,
    load_dataset,
    split_dataset,
)
from ml.drift import reference_profile
from ml.evaluate import classification_metrics, curves, measure_latency, optimise_threshold, save_plots
from ml.explain import ShapExplainer
from ml.models import IMBALANCE_LABELS, MODEL_LABELS, build_pipeline, search_space
from ml.predict import METADATA_FILE, MODEL_FILE
from ml.preprocessing import build_preprocessor
from ml.registry import make_version, read_registry, register_version
from ml.schema import FEATURES

logger = logging.getLogger("ml.train")


# --------------------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------------------


def _library_versions() -> dict[str, str]:
    import imblearn
    import shap
    import sklearn
    import xgboost

    return {
        "python": platform.python_version(),
        "numpy": np.__version__,
        "pandas": pd.__version__,
        "scikit-learn": sklearn.__version__,
        "imbalanced-learn": imblearn.__version__,
        "xgboost": xgboost.__version__,
        "shap": shap.__version__,
        "fraudguard-ml": ml_version,
    }


class _Tracker:
    """MLflow wrapper that degrades gracefully when MLflow is disabled or unavailable."""

    def __init__(self, cfg: dict[str, Any], enabled: bool) -> None:
        self.mlflow: Any = None
        if not enabled:
            return
        try:
            import mlflow

            uri = cfg["tracking_uri"]
            if uri.startswith("sqlite:///") and not uri.startswith("sqlite:////"):
                db_path = resolve(uri.removeprefix("sqlite:///"))
                db_path.parent.mkdir(parents=True, exist_ok=True)
                uri = f"sqlite:///{db_path}"
            mlflow.set_tracking_uri(uri)
            name = cfg["experiment_name"]
            if mlflow.get_experiment_by_name(name) is None:
                art = resolve(cfg["artifact_location"])
                art.mkdir(parents=True, exist_ok=True)
                mlflow.create_experiment(name, artifact_location=art.as_uri())
            mlflow.set_experiment(name)
            self.mlflow = mlflow
        except Exception as exc:  # noqa: BLE001  # pragma: no cover
            logger.warning("MLflow disabled: %s", exc)

    def start(self, name: str, nested: bool = False) -> Any:
        if self.mlflow is None:
            from contextlib import nullcontext

            return nullcontext()
        return self.mlflow.start_run(run_name=name, nested=nested)

    def params(self, params: dict[str, Any]) -> None:
        if self.mlflow:
            self.mlflow.log_params({k: str(v)[:250] for k, v in params.items()})

    def metrics(self, metrics: dict[str, float]) -> None:
        if self.mlflow:
            self.mlflow.log_metrics({k: float(v) for k, v in metrics.items() if v is not None})

    def tags(self, tags: dict[str, str]) -> None:
        if self.mlflow:
            self.mlflow.set_tags(tags)

    def artifact(self, path: Path) -> None:
        if self.mlflow:
            self.mlflow.log_artifact(str(path))

    def run_id(self) -> str | None:
        if self.mlflow and self.mlflow.active_run():
            return self.mlflow.active_run().info.run_id
        return None


def _json_safe(value: Any) -> Any:
    if isinstance(value, dict):
        return {str(k): _json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_json_safe(v) for v in value]
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating,)):
        return float(value)
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    return str(value)


def _clean_params(params: dict[str, Any]) -> dict[str, Any]:
    return {k.split("__", 1)[-1] if k.startswith("model__") else k: _json_safe(v) for k, v in params.items()}


def _write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as fh:
        json.dump(_json_safe(data), fh, indent=2)


# --------------------------------------------------------------------------------------
# Data
# --------------------------------------------------------------------------------------


def load_training_data(cfg: dict[str, Any]) -> tuple[pd.DataFrame, dict[str, Any]]:
    if cfg["data_source"] == "synthetic":
        path = resolve(cfg["data"]["synthetic_path"])
        if not path.exists():
            logger.info("Generating synthetic dataset at %s", path)
            path.parent.mkdir(parents=True, exist_ok=True)
            generate_synthetic_transactions(seed=cfg["project"]["random_seed"]).to_csv(path, index=False)
        df = load_dataset(path)
        name = "FraudGuard synthetic demo data"
    else:
        path = resolve(cfg["data"]["raw_path"])
        df = load_dataset(path)
        name = "Kaggle Credit Card Fraud Detection (mlg-ulb)"
    info = {
        "name": name,
        "source": cfg["data_source"],
        "path": str(path.relative_to(resolve("."))) if path.is_relative_to(resolve(".")) else path.name,
        "sha256": file_sha256(path),
        "rows": int(len(df)),
        "fraud": int(df["Class"].sum()),
        "fraud_rate": float(df["Class"].mean()),
    }
    return df, info


# --------------------------------------------------------------------------------------
# Training
# --------------------------------------------------------------------------------------


def tune_candidate(
    candidate: dict[str, Any], splits: DataSplits, cfg: dict[str, Any], pos_weight: float
) -> tuple[Any, dict[str, Any]]:
    seed = cfg["project"]["random_seed"]
    pipe = build_pipeline(
        candidate["model"], candidate["imbalance"], seed, pos_weight, cfg["preprocessing"]["log_amount"]
    )
    cv = StratifiedKFold(n_splits=cfg["cv"]["n_splits"], shuffle=True, random_state=seed)
    search = RandomizedSearchCV(
        pipe,
        search_space(candidate["model"], candidate["imbalance"]),
        n_iter=cfg["tuning"]["n_iter"],
        scoring=cfg["cv"]["scoring"],
        cv=cv,
        random_state=seed,
        n_jobs=1,
        refit=True,
        error_score="raise",
    )
    t0 = time.perf_counter()
    search.fit(splits.X_train, splits.y_train)
    search_seconds = time.perf_counter() - t0
    best = int(search.best_index_)
    info = {
        "cv_average_precision_mean": float(search.cv_results_["mean_test_score"][best]),
        "cv_average_precision_std": float(search.cv_results_["std_test_score"][best]),
        "best_params": _clean_params(search.best_params_),
        "tuning_seconds": float(search_seconds),
        "training_seconds": float(search.refit_time_),
        "n_candidates_searched": int(len(search.cv_results_["params"])),
    }
    return search.best_estimator_, info


def evaluate_estimator(
    name: str,
    estimator: Any,
    splits: DataSplits,
    cfg: dict[str, Any],
    probabilistic: bool = True,
    score_fn: Any = None,
) -> dict[str, Any]:
    score = score_fn or (lambda X: estimator.predict_proba(X)[:, 1])
    val_scores = score(splits.X_val)
    thr = optimise_threshold(
        splits.y_val.to_numpy(), val_scores, cfg["threshold"]["objective"], cfg["threshold"]["min_precision"]
    )
    test_scores = score(splits.X_test)
    return {
        "validation": {
            **classification_metrics(splits.y_val.to_numpy(), val_scores, thr["threshold"], probabilistic),
        },
        "threshold_selection": thr,
        "test": classification_metrics(splits.y_test.to_numpy(), test_scores, thr["threshold"], probabilistic),
        "curves": curves(splits.y_test.to_numpy(), test_scores, probabilistic),
        "latency": measure_latency(lambda X: score(X), splits.X_test),
        "_test_scores": test_scores,
    }


def train_isolation_forest(splits: DataSplits, cfg: dict[str, Any]) -> dict[str, Any]:
    seed = cfg["project"]["random_seed"]
    pre = build_preprocessor(cfg["preprocessing"]["log_amount"])
    model = IsolationForest(
        n_estimators=cfg["isolation_forest"]["n_estimators"], contamination="auto", random_state=seed, n_jobs=-1
    )
    t0 = time.perf_counter()
    Xt = pre.fit_transform(splits.X_train)
    model.fit(Xt)  # labels are NOT used
    seconds = time.perf_counter() - t0

    def score(X: pd.DataFrame) -> np.ndarray:
        return -model.score_samples(pre.transform(X))  # higher = more anomalous

    res = evaluate_estimator("isolation_forest", None, splits, cfg, probabilistic=False, score_fn=score)
    res.update(
        {
            "id": "isolation_forest__unsupervised",
            "model": "isolation_forest",
            "imbalance": "unsupervised",
            "display_name": "Isolation Forest (anomaly baseline)",
            "cv_average_precision_mean": None,
            "cv_average_precision_std": None,
            "best_params": {"n_estimators": cfg["isolation_forest"]["n_estimators"], "contamination": "auto"},
            "tuning_seconds": float(seconds),
            "training_seconds": float(seconds),
            "probabilistic": False,
            "notes": "Unsupervised anomaly score (not a probability). Threshold chosen on validation.",
        }
    )
    return res


def calibrate(best_pipeline: Any, splits: DataSplits, cfg: dict[str, Any]) -> tuple[Any, Any, dict[str, Any]]:
    """Return (deployed_estimator, base_pipeline_for_shap, calibration_info)."""
    seed = cfg["project"]["random_seed"]
    val_uncal = best_pipeline.predict_proba(splits.X_val)[:, 1]
    results = {"none": float(brier_score_loss(splits.y_val, val_uncal))}
    fitted: dict[str, Any] = {}
    if cfg["calibration"]["enabled"]:
        for method in cfg["calibration"]["methods"]:
            cal = CalibratedClassifierCV(
                clone(best_pipeline),
                method=method,
                cv=StratifiedKFold(3, shuffle=True, random_state=seed),
                ensemble=False,
            )
            cal.fit(splits.X_train, splits.y_train)
            fitted[method] = cal
            results[method] = float(brier_score_loss(splits.y_val, cal.predict_proba(splits.X_val)[:, 1]))
    chosen = min(results, key=lambda k: results[k])
    info = {
        "method": chosen,
        "validation_brier": results,
        "note": "Calibration fitted with internal 3-fold CV on the training split; chosen by validation Brier score.",
    }
    if chosen == "none":
        return best_pipeline, best_pipeline, info
    cal = fitted[chosen]
    return cal, cal.calibrated_classifiers_[0].estimator, info


def run(
    profile: str | None = None, config_path: str | None = None, activate: bool | None = None, no_mlflow: bool = False
) -> dict[str, Any]:
    cfg = load_config(config_path, profile)
    seed = int(cfg["project"]["random_seed"])
    np.random.seed(seed)
    demo = cfg["data_source"] == "synthetic"
    started = datetime.now(UTC)
    logger.info("Profile=%s data_source=%s", cfg["profile"], cfg["data_source"])

    df, dataset_info = load_training_data(cfg)
    splits = split_dataset(
        df,
        cfg["data"]["split"]["test_size"],
        cfg["data"]["split"]["validation_size"],
        seed,
        cfg["data"]["drop_duplicates"],
    )
    dataset_info["duplicates_dropped"] = splits.dropped_duplicates
    dataset_info["splits"] = splits.sizes()
    pos_weight = float((splits.y_train == 0).sum() / max(1, (splits.y_train == 1).sum()))
    logger.info("Splits: %s", dataset_info["splits"])

    tracker = _Tracker(cfg["mlflow"], cfg["mlflow"]["enabled"] and not no_mlflow)
    results: list[dict[str, Any]] = []
    estimators: dict[str, Any] = {}

    with tracker.start(f"training-{cfg['profile']}-{started:%Y%m%d-%H%M%S}"):
        parent_run_id = tracker.run_id()
        tracker.params(
            {
                "profile": cfg["profile"],
                "seed": seed,
                "data_source": cfg["data_source"],
                "dataset_sha256": dataset_info["sha256"],
                "cv_folds": cfg["cv"]["n_splits"],
                "n_iter": cfg["tuning"]["n_iter"],
            }
        )

        for cand in cfg["candidates"]:
            logger.info("Tuning %s ...", cand["name"])
            with tracker.start(cand["name"], nested=True):
                est, info = tune_candidate(cand, splits, cfg, pos_weight)
                ev = evaluate_estimator(cand["name"], est, splits, cfg)
                res = {
                    "id": cand["name"],
                    "model": cand["model"],
                    "imbalance": cand["imbalance"],
                    "display_name": f"{MODEL_LABELS[cand['model']]} · {IMBALANCE_LABELS[cand['imbalance']]}",
                    "probabilistic": True,
                    **info,
                    **ev,
                }
                tracker.params({"model": cand["model"], "imbalance": cand["imbalance"], **info["best_params"]})
                tracker.metrics(
                    {
                        "cv_ap": info["cv_average_precision_mean"],
                        "val_ap": ev["validation"]["average_precision"],
                        **{
                            f"test_{k}": ev["test"][k]
                            for k in ("average_precision", "roc_auc", "precision", "recall", "f1")
                        },
                        "training_seconds": info["training_seconds"],
                    }
                )
                results.append(res)
                estimators[cand["name"]] = est
                logger.info(
                    "  cv AP=%.4f val AP=%.4f test AP=%.4f",
                    info["cv_average_precision_mean"],
                    ev["validation"]["average_precision"],
                    ev["test"]["average_precision"],
                )

        if cfg["isolation_forest"]["enabled"]:
            with tracker.start("isolation_forest__unsupervised", nested=True):
                iso = train_isolation_forest(splits, cfg)
                tracker.metrics(
                    {"val_ap": iso["validation"]["average_precision"], "test_ap": iso["test"]["average_precision"]}
                )
                results.append(iso)

        # ---- Model selection: validation average precision (test set is NOT used) ----
        supervised = [r for r in results if r["probabilistic"]]
        best = max(supervised, key=lambda r: r["validation"]["average_precision"])
        for r in results:
            r["is_best"] = r["id"] == best["id"]
        logger.info("Selected %s (validation AP=%.4f)", best["id"], best["validation"]["average_precision"])

        deployed, base_pipeline, cal_info = calibrate(estimators[best["id"]], splits, cfg)
        deployed_eval = evaluate_estimator("deployed", deployed, splits, cfg)
        threshold = deployed_eval["threshold_selection"]["threshold"]
        uncertain = threshold * float(cfg["risk"]["uncertain_fraction"])

        # ---- Explainability ----
        rng = np.random.default_rng(seed)
        bg_idx = rng.choice(
            len(splits.X_train), size=min(cfg["explain"]["background_size"], len(splits.X_train)), replace=False
        )
        background = splits.X_train.iloc[bg_idx]
        explainer = ShapExplainer(base_pipeline, best["model"], background)
        sample_n = min(cfg["explain"]["shap_sample_size"], len(splits.X_test))
        shap_sample = splits.X_test.sample(n=sample_n, random_state=seed)
        t0 = time.perf_counter()
        global_shap = explainer.global_summary(shap_sample, seed=seed)
        global_shap["seconds"] = time.perf_counter() - t0
        global_shap["sample_split"] = "test"

        model_importance = None
        inner = base_pipeline.named_steps["model"]
        if hasattr(inner, "feature_importances_"):
            from ml.preprocessing import ENGINEERED_FEATURES

            model_importance = sorted(
                (
                    {"feature": f, "importance": float(v)}
                    for f, v in zip(ENGINEERED_FEATURES, inner.feature_importances_, strict=True)
                ),
                key=lambda d: d["importance"],
                reverse=True,
            )

        # ---- Persist artifacts ----
        version = make_version(best["id"], demo)
        models_dir = resolve(cfg["output"]["models_dir"])
        out_dir = models_dir / version
        out_dir.mkdir(parents=True, exist_ok=True)
        bundle = {
            "format_version": 1,
            "estimator": deployed,
            "base_pipeline": base_pipeline,
            "model_type": best["model"],
            "threshold": threshold,
            "uncertain_threshold": uncertain,
            "background": background.reset_index(drop=True),
            "features": FEATURES,
        }
        joblib.dump(bundle, out_dir / MODEL_FILE, compress=3)
        sha = file_sha256(out_dir / MODEL_FILE)

        for r in results:
            r.pop("_test_scores", None)
        deployed_eval.pop("_test_scores", None)
        finished = datetime.now(UTC)

        metadata = {
            "version": version,
            "demo": demo,
            "model_id": best["id"],
            "model_type": best["model"],
            "display_name": best["display_name"],
            "imbalance_strategy": best["imbalance"],
            "hyperparameters": best["best_params"],
            "calibration": cal_info,
            "threshold": threshold,
            "uncertain_threshold": uncertain,
            "threshold_selection": deployed_eval["threshold_selection"],
            "risk_policy": {
                "low": f"p < {uncertain:.4f}",
                "medium": f"{uncertain:.4f} <= p < {threshold:.4f}",
                "high": f"p >= {threshold:.4f}",
            },
            "test_metrics": deployed_eval["test"],
            "validation_metrics": deployed_eval["validation"],
            "latency": deployed_eval["latency"],
            "features": FEATURES,
            "dataset": dataset_info,
            "training_config": {
                k: cfg[k]
                for k in (
                    "profile",
                    "data",
                    "preprocessing",
                    "cv",
                    "tuning",
                    "threshold",
                    "risk",
                    "calibration",
                    "explain",
                )
            },
            "random_seed": seed,
            "library_versions": _library_versions(),
            "drift_reference": reference_profile(splits.X_train, FEATURES),
            "shap_output_space": explainer.output_space,
            "artifact_sha256": sha,
            "artifact_bytes": (out_dir / MODEL_FILE).stat().st_size,
            "mlflow_run_id": parent_run_id,
            "trained_at": finished.isoformat(),
            "training_wall_seconds": (finished - started).total_seconds(),
        }
        metrics = {
            "version": version,
            "demo": demo,
            "generated_at": finished.isoformat(),
            "selection_metric": "validation average precision",
            "dataset": dataset_info,
            "best_model_id": best["id"],
            "models": results,
            "deployed": {
                "model_id": best["id"],
                "display_name": best["display_name"],
                "calibration": cal_info,
                **{k: deployed_eval[k] for k in ("validation", "threshold_selection", "test", "curves", "latency")},
            },
        }
        explainability = {
            "version": version,
            "demo": demo,
            "global": global_shap,
            "model_feature_importance": model_importance,
        }

        _write_json(out_dir / METADATA_FILE, metadata)
        _write_json(out_dir / "metrics.json", metrics)
        _write_json(out_dir / "explainability.json", explainability)
        np.savez_compressed(
            out_dir / "splits.npz",
            train=splits.X_train.index.to_numpy(),
            validation=splits.X_val.index.to_numpy(),
            test=splits.X_test.index.to_numpy(),
        )

        reg = read_registry(models_dir)
        active_meta_demo = True
        if reg.get("active"):
            p = models_dir / reg["active"] / METADATA_FILE
            if p.exists():
                active_meta_demo = json.loads(p.read_text()).get("demo", True)
        should_activate = activate if activate is not None else (not demo or active_meta_demo)
        register_version(
            models_dir,
            {
                "version": version,
                "model_id": best["id"],
                "display_name": best["display_name"],
                "demo": demo,
                "data_source": cfg["data_source"],
                "trained_at": finished.isoformat(),
                "test_average_precision": deployed_eval["test"]["average_precision"],
            },
            activate=should_activate,
        )

        # Human-friendly copies for docs/README (real runs only).
        art_dir = resolve(cfg["output"]["artifacts_dir"]) / ("demo" if demo else "")
        art_dir.mkdir(parents=True, exist_ok=True)
        for f in ("metrics.json", "explainability.json"):
            shutil.copy(out_dir / f, art_dir / f)
        plots = save_plots(results, art_dir / "plots")
        _write_json(
            art_dir / "training_summary.json",
            {
                "version": version,
                "trained_at": metadata["trained_at"],
                "dataset": dataset_info,
                "best_model": best["display_name"],
                "calibration": cal_info["method"],
                "threshold": threshold,
                "deployed_test_metrics": {
                    k: deployed_eval["test"][k]
                    for k in (
                        "average_precision",
                        "roc_auc",
                        "precision",
                        "recall",
                        "f1",
                        "accuracy",
                        "false_positive_rate",
                        "false_negative_rate",
                        "confusion_matrix",
                    )
                },
                "comparison": [
                    {
                        "id": r["id"],
                        "display_name": r["display_name"],
                        "cv_ap": r["cv_average_precision_mean"],
                        "val_ap": r["validation"]["average_precision"],
                        **{k: r["test"][k] for k in ("average_precision", "roc_auc", "precision", "recall", "f1")},
                        "training_seconds": r["training_seconds"],
                        "latency_ms": r["latency"]["single_median_ms"],
                    }
                    for r in results
                ],
                "plots": plots,
            },
        )
        tracker.metrics(
            {
                f"deployed_test_{k}": deployed_eval["test"][k]
                for k in ("average_precision", "roc_auc", "precision", "recall", "f1")
            }
        )
        tracker.tags({"model_version": version, "demo": str(demo)})
        tracker.artifact(out_dir / METADATA_FILE)
        tracker.artifact(out_dir / "metrics.json")

    logger.info("Saved model %s to %s (activated=%s)", version, out_dir, should_activate)
    return {"version": version, "metadata": metadata, "metrics": metrics}


def main() -> None:
    parser = argparse.ArgumentParser(description="Train FraudGuard AI models")
    parser.add_argument("--profile", choices=["demo"], default=None, help="Use a named config profile")
    parser.add_argument("--config", default=None, help="Path to config.yaml")
    parser.add_argument("--no-mlflow", action="store_true", help="Disable MLflow tracking")
    act = parser.add_mutually_exclusive_group()
    act.add_argument("--activate", dest="activate", action="store_true", default=None)
    act.add_argument("--no-activate", dest="activate", action="store_false")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    out = run(args.profile, args.config, args.activate, args.no_mlflow)
    m = out["metadata"]["test_metrics"]
    print(
        json.dumps(
            {
                "version": out["version"],
                "test_average_precision": round(m["average_precision"], 4),
                "test_recall": round(m["recall"], 4),
                "test_precision": round(m["precision"], 4),
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
