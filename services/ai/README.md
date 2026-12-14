---
title: ReceiptAI Worker
emoji: 🧾
colorFrom: green
colorTo: gray
sdk: docker
app_port: 8000
---

# ReceiptAI AI Worker (FastAPI)

Layanan worker Python (FastAPI) untuk ekstraksi struk belanja Indonesia menggunakan Gemini Vision dengan fallback rule-based OCR.

## Endpoint

- `GET /` - readiness check untuk Hugging Face Spaces
- `GET /health` - status liveness dan nama model aktif
- `POST /internal/v1/extract` - ekstraksi gambar struk (wajib header `X-Internal-API-Key`)

## Secrets / Variables di Hugging Face Space

Setel di **Settings -> Variables and secrets**:

- **Secret** `GEMINI_API_KEY`: API key dari Google AI Studio
- **Secret** `INTERNAL_SERVICE_KEY`: shared secret yang sama persis dengan env Vercel
- **Variable** `GEMINI_MODEL`: `gemini-3.5-flash-lite`
- **Variable** `GEMINI_ESCALATION_MODEL`: `gemini-3.5-flash`
- **Variable** `ENVIRONMENT`: `production`
