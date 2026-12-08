from __future__ import annotations

from fastapi.testclient import TestClient


def test_models_endpoints(client: TestClient) -> None:
    body = client.get("/api/v1/models").json()
    assert body["loaded"]["is_demo"] is True
    metrics = client.get("/api/v1/models/metrics").json()
    assert metrics["demo"] is True and metrics["models"]
    first = metrics["models"][0]["id"]
    detail = client.get(f"/api/v1/models/{first}").json()
    assert detail["curves"]["roc"] and detail["curves"]["pr"]
    assert client.get("/api/v1/models/deployed").status_code == 200
    assert client.get("/api/v1/models/unknown").status_code == 404
    exp = client.get("/api/v1/models/explainability").json()
    assert exp["global"]["importance"]


def test_reports_generate_and_export(client: TestClient) -> None:
    for kind in ("dataset_summary", "prediction_analysis", "model_evaluation"):
        r = client.post("/api/v1/reports/generate", json={"report_type": kind})
        assert r.status_code == 201
        rep = r.json()
        assert rep["content"]["limitations"] and rep["content"]["sections"]
        pdf = client.get(f"/api/v1/reports/{rep['id']}/pdf")
        assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
        csv = client.get(f"/api/v1/reports/{rep['id']}/csv")
        assert csv.status_code == 200 and kind.split("_")[0].title() in csv.text
    assert len(client.get("/api/v1/reports").json()) >= 3
    assert client.get("/api/v1/reports/not-a-real-id").status_code == 404
    assert client.post("/api/v1/reports/generate", json={"report_type": "bogus"}).status_code == 422


def test_events_and_history_clear(client: TestClient, sample_features: dict[str, float]) -> None:
    client.post("/api/v1/predict", json=sample_features)
    events = client.get("/api/v1/events").json()
    assert any(e["category"] == "model" for e in events)
    assert events[0]["created_at"].endswith(("Z", "+00:00"))
    r = client.delete("/api/v1/predictions/history")
    assert r.status_code == 200
    assert client.get("/api/v1/predictions/history").json()["total"] == 0


def test_cors_and_security_headers(client: TestClient) -> None:
    r = client.options(
        "/api/v1/health", headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"}
    )
    assert r.headers.get("access-control-allow-origin") == "http://localhost:5173"
    r = client.options(
        "/api/v1/health", headers={"Origin": "http://evil.example", "Access-Control-Request-Method": "GET"}
    )
    assert "access-control-allow-origin" not in r.headers
    assert client.get("/api/v1/health").headers["x-content-type-options"] == "nosniff"


def test_openapi_docs(client: TestClient) -> None:
    spec = client.get("/api/v1/openapi.json").json()
    for path in (
        "/api/v1/health",
        "/api/v1/predict",
        "/api/v1/predict/batch",
        "/api/v1/transactions/{transaction_id}",
        "/api/v1/reports/generate",
        "/api/v1/predictions/history",
    ):
        assert path in spec["paths"]
