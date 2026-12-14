import {
  InternalExtractResponseSchema,
  type InternalExtractResponse,
} from "@/lib/ai/schemas";

const DEFAULT_AI_EXTRACT_TIMEOUT_MS = 45_000;
const MIN_AI_EXTRACT_TIMEOUT_MS = 5_000;
const MAX_AI_EXTRACT_TIMEOUT_MS = 55_000;

function getAiExtractTimeoutMs(): number {
  const raw = process.env.AI_EXTRACT_TIMEOUT_MS?.trim();
  if (!raw) {
    return DEFAULT_AI_EXTRACT_TIMEOUT_MS;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_AI_EXTRACT_TIMEOUT_MS;
  }
  return Math.min(
    MAX_AI_EXTRACT_TIMEOUT_MS,
    Math.max(MIN_AI_EXTRACT_TIMEOUT_MS, parsed)
  );
}

export type AiExtractResult =
  | { ok: true; data: InternalExtractResponse }
  | {
      ok: false;
      code:
        | "INVALID_IMAGE"
        | "INVALID_AI_OUTPUT"
        | "AI_QUOTA_EXCEEDED"
        | "AI_SERVICE_UNAVAILABLE";
      message: string;
    };

function getAiServiceConfig(): {
  url: string;
  internalKey: string;
  bearerToken: string | null;
} | null {
  const url = process.env.AI_SERVICE_URL?.trim();
  const internalKey = process.env.INTERNAL_SERVICE_KEY?.trim();
  const bearerToken = process.env.AI_SERVICE_BEARER_TOKEN?.trim() || null;

  if (!url || !internalKey) {
    return null;
  }

  return {
    url: url.replace(/\/+$/, ""),
    internalKey,
    bearerToken,
  };
}

/**
 * Single Next.js client gateway to the FastAPI AI extraction worker.
 * Always validates the upstream payload through Zod before returning.
 */
export async function extractReceiptWithAi(params: {
  bytes: Uint8Array;
  mimeType: string;
  filename: string;
}): Promise<AiExtractResult> {
  const config = getAiServiceConfig();
  if (!config) {
    return {
      ok: false,
      code: "AI_SERVICE_UNAVAILABLE",
      message:
        "Layanan ekstraksi AI belum dikonfigurasi. Anda tetap dapat mencatat struk secara manual.",
    };
  }

  const formData = new FormData();
  const arrayBuffer = params.bytes.buffer.slice(
    params.bytes.byteOffset,
    params.bytes.byteOffset + params.bytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([arrayBuffer], { type: params.mimeType });
  formData.append("file", blob, params.filename);

  const headers: Record<string, string> = {
    "X-Internal-API-Key": config.internalKey,
  };
  if (config.bearerToken) {
    headers.Authorization = `Bearer ${config.bearerToken}`;
  }

  let response: Response;
  try {
    response = await fetch(`${config.url}/internal/v1/extract`, {
      method: "POST",
      headers,
      body: formData,
      signal: AbortSignal.timeout(getAiExtractTimeoutMs()),
    });
  } catch {
    return {
      ok: false,
      code: "AI_SERVICE_UNAVAILABLE",
      message:
        "Layanan AI sedang tidak merespons. Foto Anda tetap disimpan untuk diisi manual.",
    };
  }

  if (!response.ok) {
    if (response.status === 400) {
      return {
        ok: false,
        code: "INVALID_IMAGE",
        message: "Berkas gambar tidak valid atau rusak.",
      };
    }
    if (response.status === 422) {
      return {
        ok: false,
        code: "INVALID_AI_OUTPUT",
        message:
          "Hasil pembacaan otomatis belum terstruktur. Silakan lengkapi secara manual.",
      };
    }
    if (response.status === 429) {
      return {
        ok: false,
        code: "AI_QUOTA_EXCEEDED",
        message:
          "Kuota AI penyedia sedang penuh. Foto tetap tersimpan untuk pencatatan manual.",
      };
    }

    return {
      ok: false,
      code: "AI_SERVICE_UNAVAILABLE",
      message:
        "Layanan AI sedang mengalami gangguan sementara. Silakan lanjut isi manual.",
    };
  }

  let rawPayload: unknown;
  try {
    rawPayload = await response.json();
  } catch {
    return {
      ok: false,
      code: "INVALID_AI_OUTPUT",
      message:
        "Respons dari layanan AI bukan JSON yang valid. Silakan lanjut isi manual.",
    };
  }

  const parsed = InternalExtractResponseSchema.safeParse(rawPayload);
  if (!parsed.success) {
    return {
      ok: false,
      code: "INVALID_AI_OUTPUT",
      message:
        "Respons dari layanan AI tidak sesuai kontrak skema. Silakan lanjut isi manual.",
    };
  }

  return {
    ok: true,
    data: parsed.data,
  };
}
