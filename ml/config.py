"""Load ``ml/config.yaml`` and resolve optional profiles (e.g. ``demo``)."""

from __future__ import annotations

import copy
from pathlib import Path
from typing import Any

import yaml

REPO_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_CONFIG_PATH = REPO_ROOT / "ml" / "config.yaml"


def _deep_merge(base: dict[str, Any], override: dict[str, Any]) -> dict[str, Any]:
    out = copy.deepcopy(base)
    for key, value in override.items():
        if isinstance(value, dict) and isinstance(out.get(key), dict):
            out[key] = _deep_merge(out[key], value)
        else:
            out[key] = copy.deepcopy(value)
    return out


def load_config(path: str | Path | None = None, profile: str | None = None) -> dict[str, Any]:
    """Load the YAML config, optionally applying a named profile on top."""
    cfg_path = Path(path) if path else DEFAULT_CONFIG_PATH
    with cfg_path.open("r", encoding="utf-8") as fh:
        cfg: dict[str, Any] = yaml.safe_load(fh)

    profiles = cfg.pop("profiles", {}) or {}
    cfg["profile"] = profile or "full"
    if profile:
        if profile not in profiles:
            raise ValueError(f"Unknown profile '{profile}'. Available: {sorted(profiles)}")
        prof = dict(profiles[profile])
        subset = prof.pop("candidates_subset", None)
        cfg = _deep_merge(cfg, prof)
        if subset:
            cfg["candidates"] = [c for c in cfg["candidates"] if c["name"] in subset]
    cfg.setdefault("data_source", "kaggle")
    return cfg


def resolve(path: str | Path) -> Path:
    """Resolve a config path relative to the repository root."""
    p = Path(path)
    return p if p.is_absolute() else REPO_ROOT / p
