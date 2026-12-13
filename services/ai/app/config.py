from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Centralized configuration for the ReceiptAI FastAPI worker."""

    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash-lite"
    gemini_escalation_model: str = "gemini-2.5-flash"
    internal_service_key: str = ""
    extraction_confidence_threshold: float = 0.6
    enable_escalation: bool = True
    enable_ocr_fallback: bool = True
    max_image_bytes: int = 8 * 1024 * 1024
    environment: str = "development"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
