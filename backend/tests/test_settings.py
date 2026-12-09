"""Settings parsing from environment variables and .env files."""

from __future__ import annotations

import pytest

from app.core.config import Settings


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("http://a.test,http://b.test", ["http://a.test", "http://b.test"]),
        (" http://a.test , ,http://b.test ", ["http://a.test", "http://b.test"]),
        ('["http://a.test","http://b.test"]', ["http://a.test", "http://b.test"]),
    ],
)
def test_cors_origins_accepts_comma_separated_and_json(monkeypatch, raw, expected):
    monkeypatch.setenv("CORS_ORIGINS", raw)
    assert Settings(_env_file=None).cors_origins == expected


def test_env_example_cors_line_parses(tmp_path):
    env = tmp_path / ".env"
    env.write_text("CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173\n", encoding="utf-8")
    assert Settings(_env_file=env).cors_origins == ["http://localhost:5173", "http://127.0.0.1:5173"]
