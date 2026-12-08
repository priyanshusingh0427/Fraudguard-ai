from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import pytest
import yaml
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from ml.config import DEFAULT_CONFIG_PATH
from ml.data import generate_synthetic_transactions
from ml.train import run


@pytest.fixture(scope="session")
def workspace(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """Train a tiny synthetic demo model once for the whole API test session."""
    tmp = tmp_path_factory.mktemp("api")
    synthetic = tmp / "synthetic.csv"
    generate_synthetic_transactions(n_rows=2500, fraud_rate=0.04, seed=5).to_csv(synthetic, index=False)
    cfg = yaml.safe_load(DEFAULT_CONFIG_PATH.read_text())
    cfg["profiles"]["demo"]["candidates_subset"] = ["xgboost__scale_pos_weight"]
    cfg["profiles"]["demo"]["isolation_forest"]["enabled"] = False
    cfg["data"]["synthetic_path"] = str(synthetic)
    cfg["output"] = {"models_dir": str(tmp / "models"), "artifacts_dir": str(tmp / "artifacts")}
    cfg["mlflow"]["enabled"] = False
    cfg["calibration"]["methods"] = ["sigmoid"]
    (tmp / "config.yaml").write_text(yaml.safe_dump(cfg))
    run(profile="demo", config_path=str(tmp / "config.yaml"), no_mlflow=True)
    return tmp


def _settings(workspace: Path, db_name: str, **overrides: object) -> Settings:
    base = dict(
        environment="test",
        log_level="WARNING",
        log_json=False,
        database_url=f"sqlite:///{workspace / db_name}",
        models_dir=workspace / "models",
        kaggle_data_path=workspace / "missing_creditcard.csv",
        synthetic_data_path=workspace / "synthetic.csv",
        max_upload_mb=0.5,
        max_batch_rows=500,
        cors_origins=["http://localhost:5173"],
    )
    base.update(overrides)
    return Settings(**base)  # type: ignore[arg-type]


@pytest.fixture(scope="session")
def client(workspace: Path) -> Iterator[TestClient]:
    app = create_app(_settings(workspace, "api.db"))
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def client_without_model(tmp_path: Path, workspace: Path) -> Iterator[TestClient]:
    app = create_app(
        _settings(
            workspace,
            "nomodel.db",
            models_dir=tmp_path / "empty_models",
            database_url=f"sqlite:///{tmp_path / 'nm.db'}",
        )
    )
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="session")
def sample_features(client: TestClient) -> dict[str, float]:
    return client.get("/api/v1/samples/transaction", params={"label": "fraud", "seed": 1}).json()["features"]
