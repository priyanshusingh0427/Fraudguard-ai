"""A minimal, file-based model registry (``models/registry.json``).

MLflow tracks experiments; this registry is what the API uses at runtime so the
backend does not depend on an MLflow server being available.
"""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

REGISTRY_FILE = "registry.json"


def _path(models_dir: Path) -> Path:
    return models_dir / REGISTRY_FILE


def read_registry(models_dir: Path) -> dict[str, Any]:
    p = _path(models_dir)
    if not p.exists():
        return {"active": None, "versions": []}
    with p.open("r", encoding="utf-8") as fh:
        data = json.load(fh)
    data.setdefault("active", None)
    data.setdefault("versions", [])
    return data


def register_version(models_dir: Path, entry: dict[str, Any], activate: bool) -> dict[str, Any]:
    reg = read_registry(models_dir)
    reg["versions"] = [v for v in reg["versions"] if v["version"] != entry["version"]]
    reg["versions"].append({**entry, "registered_at": datetime.now(UTC).isoformat()})
    if activate or reg["active"] is None:
        reg["active"] = entry["version"]
    models_dir.mkdir(parents=True, exist_ok=True)
    with _path(models_dir).open("w", encoding="utf-8") as fh:
        json.dump(reg, fh, indent=2)
    return reg


def make_version(model_name: str, demo: bool) -> str:
    stamp = datetime.now(UTC).strftime("%Y%m%d-%H%M%S")
    prefix = "demo-" if demo else ""
    return f"{prefix}{model_name.replace('__', '-').replace('_', '-')}-{stamp}"
