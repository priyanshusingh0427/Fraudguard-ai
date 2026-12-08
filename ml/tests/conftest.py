from __future__ import annotations

from pathlib import Path

import pytest
import yaml

from ml.config import DEFAULT_CONFIG_PATH
from ml.data import generate_synthetic_transactions


@pytest.fixture(scope="session")
def synthetic_df():
    return generate_synthetic_transactions(n_rows=3000, fraud_rate=0.03, seed=1)


@pytest.fixture(scope="session")
def tiny_config(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """A fast demo config writing every output into a temporary directory."""
    tmp = tmp_path_factory.mktemp("mlrun")
    cfg = yaml.safe_load(DEFAULT_CONFIG_PATH.read_text())
    demo = cfg["profiles"]["demo"]
    demo["candidates_subset"] = ["logistic_regression__class_weight", "xgboost__scale_pos_weight"]
    demo["isolation_forest"]["n_estimators"] = 20
    cfg["data"]["synthetic_path"] = str(tmp / "synthetic.csv")
    cfg["output"] = {"models_dir": str(tmp / "models"), "artifacts_dir": str(tmp / "artifacts")}
    cfg["mlflow"]["enabled"] = False
    cfg["calibration"]["methods"] = ["sigmoid"]
    path = tmp / "config.yaml"
    path.write_text(yaml.safe_dump(cfg))
    return path
