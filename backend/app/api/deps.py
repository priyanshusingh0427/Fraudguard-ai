from __future__ import annotations

from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.database.session import get_db
from app.services.data_service import DatasetStore
from app.services.model_service import ModelService


def get_models(request: Request) -> ModelService:
    return request.app.state.models


def get_store(request: Request) -> DatasetStore:
    return request.app.state.store


def get_app_settings(request: Request) -> Settings:
    return request.app.state.settings


DbDep = Annotated[Session, Depends(get_db)]
ModelsDep = Annotated[ModelService, Depends(get_models)]
StoreDep = Annotated[DatasetStore, Depends(get_store)]
SettingsDep = Annotated[Settings, Depends(get_app_settings)]
