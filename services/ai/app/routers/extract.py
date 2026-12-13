import hmac
import logging
import uuid
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, UploadFile, status
from app.config import Settings, get_settings
from app.schemas.extraction import InternalExtractResponse
from app.services.gemini_extractor import (
    InvalidAIOutputError,
    ProviderRateLimitError,
    UpstreamAIError,
    extract_receipt_from_bytes,
)
from app.services.image_preprocess import InvalidImageError

logger = logging.getLogger("receipt_ai.extract")

router = APIRouter(prefix="/internal/v1", tags=["internal-extraction"])


def verify_internal_api_key(
    x_internal_api_key: str | None = Header(default=None, alias="X-Internal-API-Key"),
    settings: Settings = Depends(get_settings),
) -> None:
    expected = settings.internal_service_key.strip()
    if not expected or not x_internal_api_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "code": "UNAUTHORIZED",
                "message": "Invalid or missing internal service key.",
            },
        )

    if not hmac.compare_digest(x_internal_api_key, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "code": "UNAUTHORIZED",
                "message": "Invalid or missing internal service key.",
            },
        )


@router.post(
    "/extract",
    response_model=InternalExtractResponse,
    dependencies=[Depends(verify_internal_api_key)],
)
async def extract_receipt(
    file: UploadFile = File(...),
    override_model: str | None = Form(default=None),
    enable_escalation: bool | None = Form(default=None),
    enable_few_shot: bool = Form(default=True),
    enable_ocr_fallback: bool | None = Form(default=None),
    settings: Settings = Depends(get_settings),
) -> InternalExtractResponse:
    request_id = str(uuid.uuid4())
    raw_bytes = await file.read(settings.max_image_bytes + 1)

    if len(raw_bytes) > settings.max_image_bytes:
        logger.warning(
            "extract request_id=%s status=400 error=PAYLOAD_TOO_LARGE",
            request_id,
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "INVALID_IMAGE",
                "message": "Image exceeds maximum allowed byte size.",
            },
        )

    try:
        result = extract_receipt_from_bytes(
            raw_bytes,
            settings=settings,
            override_model=override_model,
            allow_escalation=enable_escalation,
            allow_ocr_fallback=enable_ocr_fallback,
            use_few_shot=enable_few_shot,
        )
        logger.info(
            "extract request_id=%s status=200 model=%s latency_ms=%d retries=%d escalated=%s fallback=%s is_receipt=%s",
            request_id,
            result.meta.ai_model,
            result.meta.latency_ms,
            result.meta.retry_count,
            result.meta.escalated,
            result.meta.fallback_used or "none",
            result.extraction.is_receipt,
        )
        return result
    except InvalidImageError as exc:
        logger.warning("extract request_id=%s status=400 error=INVALID_IMAGE", request_id)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_IMAGE", "message": str(exc)},
        ) from exc
    except InvalidAIOutputError as exc:
        logger.warning(
            "extract request_id=%s status=422 error=INVALID_AI_OUTPUT",
            request_id,
        )
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"code": "INVALID_AI_OUTPUT", "message": str(exc)},
        ) from exc
    except ProviderRateLimitError as exc:
        logger.warning(
            "extract request_id=%s status=429 error=PROVIDER_RATE_LIMITED",
            request_id,
        )
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={"code": "PROVIDER_RATE_LIMITED", "message": str(exc)},
        ) from exc
    except UpstreamAIError as exc:
        logger.error(
            "extract request_id=%s status=502 error=UPSTREAM_ERROR",
            request_id,
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={"code": "UPSTREAM_ERROR", "message": str(exc)},
        ) from exc
