from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_root_readiness_returns_ok() -> None:
    response = client.get("/")
    assert response.status_code == 200

    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "receipt-ai-worker"
    assert payload["health"] == "/health"


def test_health_check_returns_ok() -> None:
    response = client.get("/health")
    assert response.status_code == 200

    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "receipt-ai-worker"
    assert "gemini_api_key" not in payload
    assert "internal_service_key" not in payload
