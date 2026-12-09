"""Environment-based application settings (12-factor style)."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Annotated

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]
BACKEND_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(REPO_ROOT / ".env", BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        protected_namespaces=(),
    )

    app_name: str = "FraudGuard AI"
    app_version: str = "1.0.0"
    environment: str = Field(default="development", description="development | test | production")
    log_level: str = "INFO"
    log_json: bool = True

    database_url: str = f"sqlite:///{(BACKEND_ROOT / 'fraudguard.db').as_posix()}"
    # NoDecode: accept the comma-separated form from .env.example instead of requiring JSON.
    cors_origins: Annotated[list[str], NoDecode] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
    ]

    models_dir: Path = REPO_ROOT / "models"
    model_version: str | None = None  # pin a version; default = registry "active"
    kaggle_data_path: Path = REPO_ROOT / "data" / "raw" / "creditcard.csv"
    synthetic_data_path: Path = REPO_ROOT / "data" / "samples" / "synthetic_transactions.csv"
    load_kaggle_dataset: bool = True

    max_upload_mb: float = 5.0
    max_batch_rows: int = 10_000
    max_request_body_mb: float = 6.0
    max_export_rows: int = 50_000
    allow_history_delete: bool = True

    github_repo_url: str | None = None

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, v: object) -> object:
        if isinstance(v, str):
            if v.strip().startswith("["):
                return json.loads(v)
            return [o.strip() for o in v.split(",") if o.strip()]
        return v

    @field_validator("models_dir", "kaggle_data_path", "synthetic_data_path", mode="after")
    @classmethod
    def _abs(cls, v: Path) -> Path:
        return v if v.is_absolute() else (REPO_ROOT / v).resolve()


@lru_cache
def get_settings() -> Settings:
    return Settings()
