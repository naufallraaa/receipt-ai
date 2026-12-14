import logging
from fastapi import FastAPI
from app.config import get_settings
from app.routers.extract import router as extract_router

logging.basicConfig(level=logging.INFO)

app = FastAPI(
    title="ReceiptAI Worker",
    version="0.1.0",
    docs_url="/docs",
    redoc_url=None,
)

app.include_router(extract_router)


@app.get("/")
def root() -> dict[str, str]:
    """Root probe for Hugging Face Spaces Docker SDK and load balancers."""
    return {
        "status": "ok",
        "service": "receipt-ai-worker",
        "health": "/health",
    }


@app.get("/health")
def health_check() -> dict[str, str]:
    """Liveness check for deployment platforms and Next.js BFF."""
    settings = get_settings()
    return {
        "status": "ok",
        "service": "receipt-ai-worker",
        "environment": settings.environment,
        "model": settings.gemini_model,
    }
