import {
  InternalExtractResponseSchema,
  type InternalExtractResponse,
} from "@/lib/ai/schemas";

const AI_EXTRACT_TIMEOUT_MS = 25_000;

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

function getAiServiceConfig(): { url: string; internalKey: string } | null {
  const url = process.env.AI_SERVICE_URL?.trim();
  const internalKey = process.env.INTERNAL_SERVICE_KEY?.trim();

  if (!url || !internalKey) {
    return null;
  }

  return {
    url: url.replace(/\/+$/, ""),
    internalKey,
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

  let response: Response;
  try {
    response = await fetch(`${config.url}/internal/v1/extract`, {
      method: "POST",
      headers: {
        "X-Internal-API-Key": config.internalKey,
      },
      body: formData,
      signal: AbortSignal.timeout(AI_EXTRACT_TIMEOUT_MS),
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
