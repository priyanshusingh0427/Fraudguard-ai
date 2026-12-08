"""Model factory: builds leakage-safe pipelines and hyperparameter search spaces."""

from __future__ import annotations

from typing import Any

from imblearn.over_sampling import SMOTE
from imblearn.pipeline import Pipeline
from scipy.stats import loguniform, randint, uniform
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier
from xgboost import XGBClassifier

from ml.preprocessing import build_preprocessor

MODEL_LABELS: dict[str, str] = {
    "logistic_regression": "Logistic Regression",
    "decision_tree": "Decision Tree",
    "random_forest": "Random Forest",
    "xgboost": "XGBoost",
    "isolation_forest": "Isolation Forest",
}

IMBALANCE_LABELS: dict[str, str] = {
    "none": "None",
    "class_weight": "Class weighting",
    "smote": "SMOTE oversampling",
    "scale_pos_weight": "XGBoost scale_pos_weight",
    "unsupervised": "Unsupervised (labels not used)",
}


def _estimator(model: str, imbalance: str, seed: int, pos_weight: float) -> Any:
    balanced = "balanced" if imbalance == "class_weight" else None
    if model == "logistic_regression":
        return LogisticRegression(max_iter=2000, class_weight=balanced, random_state=seed)
    if model == "decision_tree":
        return DecisionTreeClassifier(class_weight=balanced, random_state=seed)
    if model == "random_forest":
        return RandomForestClassifier(
            n_estimators=200,
            class_weight="balanced_subsample" if balanced else None,
            n_jobs=-1,
            random_state=seed,
        )
    if model == "xgboost":
        return XGBClassifier(
            n_estimators=300,
            tree_method="hist",
            eval_metric="aucpr",
            scale_pos_weight=pos_weight if imbalance == "scale_pos_weight" else 1.0,
            n_jobs=-1,
            random_state=seed,
        )
    raise ValueError(f"Unknown model '{model}'")


def build_pipeline(model: str, imbalance: str, seed: int, pos_weight: float = 1.0, log_amount: bool = True) -> Pipeline:
    """preprocess -> [SMOTE] -> model. SMOTE is only applied during ``fit``."""
    if imbalance == "class_weight" and model == "xgboost":
        raise ValueError("Use scale_pos_weight for XGBoost instead of class_weight")
    if imbalance == "scale_pos_weight" and model != "xgboost":
        raise ValueError("scale_pos_weight is only valid for XGBoost")
    steps: list[tuple[str, Any]] = [("preprocess", build_preprocessor(log_amount))]
    if imbalance == "smote":
        steps.append(("smote", SMOTE(random_state=seed, k_neighbors=5)))
    steps.append(("model", _estimator(model, imbalance, seed, pos_weight)))
    return Pipeline(steps)


def search_space(model: str, imbalance: str) -> dict[str, Any]:
    """Hyperparameter distributions for ``RandomizedSearchCV``."""
    space: dict[str, Any]
    if model == "logistic_regression":
        space = {"model__C": loguniform(1e-3, 10)}
    elif model == "decision_tree":
        space = {
            "model__max_depth": randint(3, 15),
            "model__min_samples_leaf": randint(1, 50),
            "model__criterion": ["gini", "entropy"],
        }
    elif model == "random_forest":
        space = {
            "model__max_depth": [8, 12, 16, None],
            "model__min_samples_leaf": randint(1, 10),
            "model__max_features": ["sqrt", 0.3],
            "model__max_samples": [0.5, 0.8],
        }
    elif model == "xgboost":
        space = {
            "model__max_depth": randint(3, 8),
            "model__learning_rate": loguniform(0.02, 0.2),
            "model__subsample": uniform(0.7, 0.3),
            "model__colsample_bytree": uniform(0.6, 0.4),
            "model__min_child_weight": randint(1, 8),
        }
    else:
        raise ValueError(f"Unknown model '{model}'")
    if imbalance == "smote":
        # Partial oversampling is often better than a fully balanced 1:1 ratio.
        space["smote__sampling_strategy"] = [0.05, 0.1, 0.25]
    return space
