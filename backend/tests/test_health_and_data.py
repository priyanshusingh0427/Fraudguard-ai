from __future__ import annotations

from fastapi.testclient import TestClient


def test_health_reports_model_and_demo_dataset(client: TestClient) -> None:
    r = client.get("/api/v1/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["model_loaded"] is True
    assert body["is_demo_model"] is True
    assert body["datasets"] == ["synthetic"]  # Kaggle file is absent in tests
    assert body["default_dataset"] == "synthetic"


def test_dataset_info_reports_missing_kaggle(client: TestClient) -> None:
    body = client.get("/api/v1/dataset/info").json()
    assert "kaggle" in body["unavailable"]
    ds = body["datasets"][0]
    assert ds["is_synthetic"] is True and ds["rows"] == 2500
    assert ds["split_counts"].get("test", 0) > 0  # model trained on this exact file


def test_unavailable_dataset_returns_404(client: TestClient) -> None:
    r = client.get("/api/v1/dashboard/summary", params={"dataset": "kaggle"})
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "dataset_unavailable"


def test_dashboard_summary_counts_are_consistent(client: TestClient) -> None:
    body = client.get("/api/v1/dashboard/summary").json()
    k = body["kpis"]
    assert k["total"] == k["fraud"] + k["legitimate"] == 2500
    assert sum(p["total"] for p in body["activity"]) == k["total"]
    assert len(body["recent_transactions"]) == 8
    assert body["model"]["is_demo"] is True


def test_dashboard_time_range_filter(client: TestClient) -> None:
    all_ = client.get("/api/v1/dashboard/summary").json()["kpis"]["total"]
    d1 = client.get("/api/v1/dashboard/summary", params={"time_range": "day1"}).json()["kpis"]["total"]
    d2 = client.get("/api/v1/dashboard/summary", params={"time_range": "day2"}).json()["kpis"]["total"]
    assert d1 + d2 == all_


def test_analytics(client: TestClient) -> None:
    body = client.get("/api/v1/analytics", params={"split": "test"}).json()
    assert body["counts"]["total"] == 500
    assert len(body["hour_of_day"]) == 24
    assert body["correlations"]["matrix_features"][-1] == "Class"
    assert {r["category"] for r in body["risk_distribution"]} == {"low", "medium", "high"}


def test_transactions_pagination_filter_sort(client: TestClient) -> None:
    r = client.get(
        "/api/v1/transactions", params={"page_size": 10, "actual": "fraud", "sort_by": "amount", "sort_dir": "desc"}
    )
    body = r.json()
    assert r.status_code == 200 and len(body["items"]) == 10
    assert all(i["actual_class"] == 1 for i in body["items"])
    amounts = [i["amount"] for i in body["items"]]
    assert amounts == sorted(amounts, reverse=True)
    assert body["total"] == 100


def test_transaction_detail_and_not_found(client: TestClient) -> None:
    first = client.get("/api/v1/transactions", params={"page_size": 1}).json()["items"][0]
    d = client.get(f"/api/v1/transactions/{first['id']}").json()
    assert len(d["features"]) == 30 and d["is_synthetic"] is True
    assert client.get("/api/v1/transactions/SYN-99999").status_code == 404
    assert client.get("/api/v1/transactions/../etc").status_code == 404


def test_transactions_export_csv(client: TestClient) -> None:
    r = client.get("/api/v1/transactions/export", params={"actual": "fraud"})
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    lines = r.text.strip().splitlines()
    assert lines[0].startswith("id,dataset,split,Time") and len(lines) == 101


def test_invalid_query_params_rejected(client: TestClient) -> None:
    assert client.get("/api/v1/transactions", params={"page_size": 1000}).status_code == 422
    assert client.get("/api/v1/transactions", params={"prob_min": 2}).status_code == 422
