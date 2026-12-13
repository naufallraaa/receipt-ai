import json
import time
from typing import Any, Callable, Protocol
from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import ValidationError
from app.config import Settings
from app.parsers.date import parse_receipt_date
from app.parsers.rupiah import parse_rupiah
from app.schemas.extraction import (
    ExtractionMeta,
    GeminiReceiptResponseSchema,
    InternalExtractResponse,
    ReceiptExtraction,
    ValidationWarning,
)
from app.services.escalation import choose_better_extraction, should_escalate
from app.services.image_preprocess import preprocess_receipt_image
from app.services.ocr_fallback import (
    OCRFallbackUnavailableError,
    OCRRunnerProtocol,
    PaddleOCRRunner,
    parse_ocr_lines_to_receipt,
)
from app.services.prompt import (
    RETRY_CORRECTION_PROMPT,
    SYSTEM_PROMPT,
    USER_EXTRACT_PROMPT,
    get_system_prompt,
)
from app.validators.receipt import validate_receipt_business_rules


class InvalidAIOutputError(ValueError):
    """Raised when Gemini output stays invalid after the single allowed retry."""


class ProviderRateLimitError(RuntimeError):
    """Raised when the upstream AI provider returns HTTP 429 / quota exhaustion."""


class UpstreamAIError(RuntimeError):
    """Raised when the upstream AI provider fails or is misconfigured."""


class GeminiClientProtocol(Protocol):
    def generate_receipt_json(
        self,
        *,
        image_bytes: bytes,
        mime_type: str,
        model: str,
        prompt: str,
    ) -> str: ...


class GoogleGenAIRunner:
    """Single entry point wrapping the official google-genai SDK."""

    def __init__(self, api_key: str) -> None:
        self._client = genai.Client(api_key=api_key)

    def generate_receipt_json(
        self,
        *,
        image_bytes: bytes,
        mime_type: str,
        model: str,
        prompt: str,
        system_instruction: str = SYSTEM_PROMPT,
    ) -> str:
        image_part = types.Part.from_bytes(data=image_bytes, mime_type=mime_type)
        config = types.GenerateContentConfig(
            system_instruction=system_instruction,
            response_mime_type="application/json",
            response_schema=GeminiReceiptResponseSchema,
            temperature=0.1,
        )

        response = self._client.models.generate_content(
            model=model,
            contents=[image_part, prompt],
            config=config,
        )

        text = getattr(response, "text", None)
        if isinstance(text, str) and text.strip():
            return text

        parsed = getattr(response, "parsed", None)
        if isinstance(parsed, ReceiptExtraction):
            return parsed.model_dump_json()

        raise InvalidAIOutputError("Empty response returned by AI provider.")


def _is_rate_limit_exception(exc: Exception) -> bool:
    code = getattr(exc, "code", None)
    status_code = getattr(exc, "status_code", None)
    if code == 429 or status_code == 429:
        return True

    message = str(exc).lower()
    return "429" in message or "resource_exhausted" in message or "quota" in message


def _call_model_guarded(
    runner: GeminiClientProtocol,
    *,
    image_bytes: bytes,
    mime_type: str,
    model: str,
    prompt: str,
    system_instruction: str | None = None,
) -> str:
    try:
        kwargs: dict[str, Any] = {
            "image_bytes": image_bytes,
            "mime_type": mime_type,
            "model": model,
            "prompt": prompt,
        }
        if system_instruction is not None:
            kwargs["system_instruction"] = system_instruction
        return runner.generate_receipt_json(**kwargs)
    except InvalidAIOutputError:
        raise
    except genai_errors.APIError as exc:
        if _is_rate_limit_exception(exc):
            raise ProviderRateLimitError("AI provider quota exhausted.") from exc
        raise UpstreamAIError("AI provider returned an upstream error.") from exc
    except Exception as exc:
        if _is_rate_limit_exception(exc):
            raise ProviderRateLimitError("AI provider quota exhausted.") from exc
        raise UpstreamAIError("Failed to communicate with AI provider.") from exc


def _normalize_payload(payload: Any) -> Any:
    if not isinstance(payload, dict):
        return payload

    normalized = dict(payload)

    if isinstance(normalized.get("date"), str):
        parsed_date = parse_receipt_date(normalized["date"])
        if parsed_date is not None:
            normalized["date"] = parsed_date

    for field in ("subtotal", "tax", "service_charge", "discount", "total"):
        raw_amount = normalized.get(field)
        if isinstance(raw_amount, str):
            parsed_amount = parse_rupiah(raw_amount)
            if parsed_amount is not None:
                normalized[field] = parsed_amount

    items = normalized.get("items")
    if isinstance(items, list):
        next_items = []
        for item in items:
            if isinstance(item, dict):
                item_copy = dict(item)
                for item_field in ("unit_price", "subtotal"):
                    raw_item_amount = item_copy.get(item_field)
                    if isinstance(raw_item_amount, str):
                        parsed_item_amount = parse_rupiah(raw_item_amount)
                        if parsed_item_amount is not None:
                            item_copy[item_field] = parsed_item_amount
                next_items.append(item_copy)
            else:
                next_items.append(item)
        normalized["items"] = next_items

    return normalized


def _parse_and_validate_json(raw_json: str) -> ReceiptExtraction:
    cleaned = raw_json.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`")
        if cleaned.lower().startswith("json"):
            cleaned = cleaned[4:].strip()

    try:
        payload: Any = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        raise InvalidAIOutputError("Model output is not valid JSON.") from exc

    payload = _normalize_payload(payload)

    try:
        return ReceiptExtraction.model_validate(payload)
    except ValidationError as exc:
        raise InvalidAIOutputError("Model JSON failed schema validation.") from exc


def _run_model_with_single_retry(
    runner: GeminiClientProtocol,
    *,
    image_bytes: bytes,
    mime_type: str,
    model: str,
    system_instruction: str | None = None,
) -> tuple[ReceiptExtraction, int]:
    retry_count = 0
    try:
        raw_json = _call_model_guarded(
            runner,
            image_bytes=image_bytes,
            mime_type=mime_type,
            model=model,
            prompt=USER_EXTRACT_PROMPT,
            system_instruction=system_instruction,
        )
        return _parse_and_validate_json(raw_json), retry_count
    except InvalidAIOutputError:
        retry_count = 1
        raw_json = _call_model_guarded(
            runner,
            image_bytes=image_bytes,
            mime_type=mime_type,
            model=model,
            prompt=f"{USER_EXTRACT_PROMPT}\n\n{RETRY_CORRECTION_PROMPT}",
            system_instruction=system_instruction,
        )
        return _parse_and_validate_json(raw_json), retry_count


def _try_ocr_fallback(
    image_bytes: bytes,
    *,
    image_hash: str,
    start_time: float,
    ocr_runner_factory: Callable[[], OCRRunnerProtocol],
) -> InternalExtractResponse | None:
    try:
        ocr_runner = ocr_runner_factory()
        lines = ocr_runner.extract_text_lines(image_bytes)
        raw_dict = parse_ocr_lines_to_receipt(lines)
        extraction = ReceiptExtraction.model_validate(raw_dict)
    except (OCRFallbackUnavailableError, ValidationError, Exception):
        return None

    warnings_raw = (
        validate_receipt_business_rules(extraction.model_dump())
        if extraction.is_receipt
        else []
    )
    latency_ms = max(0, int((time.perf_counter() - start_time) * 1000))

    return InternalExtractResponse(
        extraction=extraction,
        meta=ExtractionMeta(
            ai_model="paddleocr-rules",
            latency_ms=latency_ms,
            retry_count=0,
            escalated=False,
            fallback_used="paddleocr",
            image_hash=image_hash,
        ),
        validation_warnings=[ValidationWarning.model_validate(w) for w in warnings_raw],
    )


def extract_receipt_from_bytes(
    raw_bytes: bytes,
    *,
    settings: Settings,
    runner_factory: Callable[[str], GeminiClientProtocol] = GoogleGenAIRunner,
    ocr_runner_factory: Callable[[], OCRRunnerProtocol] = PaddleOCRRunner,
    override_model: str | None = None,
    allow_escalation: bool | None = None,
    allow_ocr_fallback: bool | None = None,
    use_few_shot: bool = True,
) -> InternalExtractResponse:
    """
    Preprocesses image bytes, calls Gemini Vision with strict schema:
    - Retries at most once on malformed JSON.
    - Escalates at most once to gemini_escalation_model when confidence < threshold
      or serious validation warnings occur.
    - Falls back to PaddleOCR + deterministic parser when Gemini fails or hits 429
      and OCR fallback is enabled and installed.
    """
    start = time.perf_counter()

    processed = preprocess_receipt_image(
        raw_bytes,
        max_bytes=settings.max_image_bytes,
    )

    use_escalation = (
        settings.enable_escalation if allow_escalation is None else allow_escalation
    )
    use_ocr_fallback = (
        settings.enable_ocr_fallback
        if allow_ocr_fallback is None
        else allow_ocr_fallback
    )

    if not settings.gemini_api_key.strip():
        if use_ocr_fallback:
            fallback_result = _try_ocr_fallback(
                processed.bytes_data,
                image_hash=processed.sha256,
                start_time=start,
                ocr_runner_factory=ocr_runner_factory,
            )
            if fallback_result is not None:
                return fallback_result
        raise UpstreamAIError("GEMINI_API_KEY is not configured.")

    runner = runner_factory(settings.gemini_api_key)
    primary_model = (override_model or settings.gemini_model).strip()
    escalation_model = settings.gemini_escalation_model.strip()
    system_instruction = None if use_few_shot else get_system_prompt(use_few_shot=False)

    try:
        extraction, retry_count = _run_model_with_single_retry(
            runner,
            image_bytes=processed.bytes_data,
            mime_type=processed.mime_type,
            model=primary_model,
            system_instruction=system_instruction,
        )
    except (ProviderRateLimitError, UpstreamAIError, InvalidAIOutputError):
        if use_ocr_fallback:
            fallback_result = _try_ocr_fallback(
                processed.bytes_data,
                image_hash=processed.sha256,
                start_time=start,
                ocr_runner_factory=ocr_runner_factory,
            )
            if fallback_result is not None:
                return fallback_result
        raise

    chosen_model = primary_model
    escalated = False
    warnings_raw = (
        validate_receipt_business_rules(extraction.model_dump())
        if extraction.is_receipt
        else []
    )

    if (
        use_escalation
        and escalation_model
        and escalation_model != primary_model
        and should_escalate(
            extraction.model_dump(),
            warnings_raw,
            confidence_threshold=settings.extraction_confidence_threshold,
        )
    ):
        try:
            escalated_raw = _call_model_guarded(
                runner,
                image_bytes=processed.bytes_data,
                mime_type=processed.mime_type,
                model=escalation_model,
                prompt=USER_EXTRACT_PROMPT,
                system_instruction=system_instruction,
            )
            escalated_extraction = _parse_and_validate_json(escalated_raw)
            escalated_warnings = (
                validate_receipt_business_rules(escalated_extraction.model_dump())
                if escalated_extraction.is_receipt
                else []
            )
            escalated = True
            used_escalated, chosen_dict, chosen_warnings = choose_better_extraction(
                extraction.model_dump(),
                warnings_raw,
                escalated_extraction.model_dump(),
                escalated_warnings,
            )
            if used_escalated:
                extraction = ReceiptExtraction.model_validate(chosen_dict)
                warnings_raw = chosen_warnings
                chosen_model = escalation_model
        except (ProviderRateLimitError, UpstreamAIError, InvalidAIOutputError):
            # Keep the primary extraction rather than failing the request.
            pass

    latency_ms = max(0, int((time.perf_counter() - start) * 1000))

    return InternalExtractResponse(
        extraction=extraction,
        meta=ExtractionMeta(
            ai_model=chosen_model,
            latency_ms=latency_ms,
            retry_count=retry_count,
            escalated=escalated,
            fallback_used=None,
            image_hash=processed.sha256,
        ),
        validation_warnings=[ValidationWarning.model_validate(w) for w in warnings_raw],
    )
