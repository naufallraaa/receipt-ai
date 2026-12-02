import io
import json
from fastapi.testclient import TestClient
from PIL import Image
from app.config import Settings, get_settings
from app.main import app
from app.services.gemini_extractor import (
    InvalidAIOutputError,
    ProviderRateLimitError,
    extract_receipt_from_bytes,
)


def _make_jpeg_bytes() -> bytes:
    img = Image.new("RGB", (400, 600), color=(255, 255, 255))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def _valid_receipt_json() -> str:
    return json.dumps(
        {
            "is_receipt": True,
            "merchant": "Indomaret",
            "date": "2026-11-28",
            "items": [
                {
                    "name": "Aqua 600ml",
                    "qty": 2,
                    "unit_price": 4000,
                    "subtotal": 8000,
                }
            ],
            "subtotal": 8000,
            "tax": 0,
            "service_charge": 0,
            "discount": 0,
            "total": 8000,
            "category": "Makanan & Minuman",
            "confidence": 0.92,
            "notes": None,
        }
    )


def test_internal_extract_requires_valid_key() -> None:
    app.dependency_overrides[get_settings] = lambda: Settings(
        internal_service_key="secret-123",
        gemini_api_key="fake-key",
    )
    client = TestClient(app)

    try:
        res_missing = client.post(
            "/internal/v1/extract",
            files={"file": ("struk.jpg", _make_jpeg_bytes(), "image/jpeg")},
        )
        assert res_missing.status_code == 401

        res_wrong = client.post(
            "/internal/v1/extract",
            headers={"X-Internal-API-Key": "wrong-key"},
            files={"file": ("struk.jpg", _make_jpeg_bytes(), "image/jpeg")},
        )
        assert res_wrong.status_code == 401
    finally:
        app.dependency_overrides.clear()


def test_extractor_retries_once_on_invalid_json() -> None:
    calls = {"count": 0}

    class FakeRunner:
        def __init__(self, _api_key: str) -> None:
            pass

        def generate_receipt_json(
            self,
            *,
            image_bytes: bytes,
            mime_type: str,
            model: str,
            prompt: str,
        ) -> str:
            calls["count"] += 1
            if calls["count"] == 1:
                return "not-json-at-all"
            return _valid_receipt_json()

    settings = Settings(
        gemini_api_key="fake-key",
        gemini_model="gemini-2.5-flash-lite",
        internal_service_key="secret-123",
    )

    result = extract_receipt_from_bytes(
        _make_jpeg_bytes(),
        settings=settings,
        runner_factory=FakeRunner,
    )
    assert calls["count"] == 2
    assert result.meta.retry_count == 1
    assert result.extraction.merchant == "Indomaret"
    assert len(result.meta.image_hash) == 64


def test_extractor_stops_after_one_retry() -> None:
    calls = {"count": 0}

    class BrokenRunner:
        def __init__(self, _api_key: str) -> None:
            pass

        def generate_receipt_json(self, **_: object) -> str:
            calls["count"] += 1
            return '{"is_receipt": "wrong-type"}'

    settings = Settings(gemini_api_key="fake-key")

    try:
        extract_receipt_from_bytes(
            _make_jpeg_bytes(),
            settings=settings,
            runner_factory=BrokenRunner,
        )
        assert False, "Expected InvalidAIOutputError"
    except InvalidAIOutputError:
        assert calls["count"] == 2


def test_extractor_maps_429_rate_limit() -> None:
    class RateLimitedRunner:
        def __init__(self, _api_key: str) -> None:
            pass

        def generate_receipt_json(self, **_: object) -> str:
            raise RuntimeError("429 RESOURCE_EXHAUSTED")

    settings = Settings(gemini_api_key="fake-key")

    try:
        extract_receipt_from_bytes(
            _make_jpeg_bytes(),
            settings=settings,
            runner_factory=RateLimitedRunner,
        )
        assert False, "Expected ProviderRateLimitError"
    except ProviderRateLimitError:
        pass
