from __future__ import annotations

from fastapi.testclient import TestClient


def test_single_prediction_with_explanation(client: TestClient, sample_features: dict[str, float]) -> None:
    r = client.post("/api/v1/predict", json=sample_features)
    assert r.status_code == 200
    body = r.json()
    assert 0 <= body["fraud_probability"] <= 1
    assert body["predicted_label"] in ("fraud", "legitimate")
    assert body["risk_category"] in ("low", "medium", "high")
    assert body["is_demo_model"] is True
    assert len(body["explanation"]["contributions"]) == 30
    assert "not a guarantee" in body["disclaimer"]


def test_prediction_validation_errors(client: TestClient, sample_features: dict[str, float]) -> None:
    assert client.post("/api/v1/predict", json={"Time": 1}).status_code == 422  # Amount missing
    assert client.post("/api/v1/predict", json={**sample_features, "Amount": -1}).status_code == 422
    assert client.post("/api/v1/predict", json={**sample_features, "V3": 1e6}).status_code == 422
    r = client.post("/api/v1/predict", json={**sample_features, "card_number": "4111111111111111"})
    assert r.status_code == 422  # unknown fields are rejected, never stored


def test_explain_endpoint(client: TestClient, sample_features: dict[str, float]) -> None:
    r = client.post("/api/v1/explain", params={"top_k": 5}, json=sample_features)
    assert r.status_code == 200 and len(r.json()["contributions"]) == 5


def test_batch_prediction_and_history(client: TestClient) -> None:
    template = client.get("/api/v1/samples/template.csv", params={"rows": 120}).text
    r = client.post("/api/v1/predict/batch", files={"file": ("batch.csv", template, "text/csv")})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["summary"]["rows"] == 120 and len(body["results"]) == 120
    assert body["drift"]["available"] is True
    hist = client.get("/api/v1/predictions/history", params={"source": "batch"}).json()
    assert hist["total"] >= 120
    assert client.get("/api/v1/predictions/batches").json()[0]["rows"] == 120


def test_batch_rejects_bad_files(client: TestClient) -> None:
    def post(name: str, content: bytes | str):
        return client.post("/api/v1/predict/batch", files={"file": (name, content, "text/csv")})

    assert post("x.txt", "a").status_code == 422
    assert post("x.csv", "").status_code == 422
    r = post("x.csv", "a,b\n1,2\n")
    assert r.status_code == 422 and "missing_columns" in r.json()["error"]["details"]
    header = "Time," + ",".join(f"V{i}" for i in range(1, 29)) + ",Amount\n"
    r = post("x.csv", header + "1," + ",".join(["0"] * 28) + ",abc\n")
    assert r.status_code == 422 and r.json()["error"]["details"]["invalid_values_per_column"]["Amount"] == 1
    r = post("x.csv", header + ("1," + ",".join(["0"] * 28) + ",5\n") * 501)
    assert r.status_code == 413  # row limit
    assert post("x.csv", b"\xff\xfe\x00bad").status_code == 422
    assert post("x.csv", "x" * 600_000).status_code == 413  # size limit


def test_no_model_degrades_gracefully(client_without_model: TestClient, sample_features: dict[str, float]) -> None:
    c = client_without_model
    h = c.get("/api/v1/health").json()
    assert h["status"] == "degraded" and h["model_loaded"] is False
    r = c.post("/api/v1/predict", json=sample_features)
    assert r.status_code == 503 and r.json()["error"]["code"] == "model_unavailable"
    assert c.get("/api/v1/models/metrics").status_code == 503
    tx = c.get("/api/v1/transactions", params={"page_size": 1}).json()["items"][0]
    assert tx["prediction"] is None  # no fabricated predictions
    assert c.get("/api/v1/dashboard/summary").json()["probability_histogram"] is None
