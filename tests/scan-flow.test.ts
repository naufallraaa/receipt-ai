import { beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireApiUser = vi.fn();
const mockUpload = vi.fn();
const mockRemove = vi.fn();
const mockCreateSignedUrl = vi.fn();
const mockExtractReceiptWithAi = vi.fn();
const mockCreateReceiptDraft = vi.fn();
const mockFindCachedReceiptByHash = vi.fn();
const mockFindLearnedCategoryForUser = vi.fn();
const mockConsumeDailyScanQuota = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  requireApiUser: () => mockRequireApiUser(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    storage: {
      from: () => ({
        upload: mockUpload,
        remove: mockRemove,
        createSignedUrl: mockCreateSignedUrl,
      }),
    },
  })),
}));

vi.mock("@/lib/ai/client", () => ({
  extractReceiptWithAi: (args: unknown) => mockExtractReceiptWithAi(args),
}));

vi.mock("@/lib/db/receipts", () => ({
  createReceiptDraft: (supabase: unknown, params: unknown) =>
    mockCreateReceiptDraft(supabase, params),
  findCachedReceiptByHash: (
    supabase: unknown,
    userId: unknown,
    imageHash: unknown
  ) => mockFindCachedReceiptByHash(supabase, userId, imageHash),
  findLearnedCategoryForUser: (
    supabase: unknown,
    userId: unknown,
    merchant: unknown
  ) => mockFindLearnedCategoryForUser(supabase, userId, merchant),
}));

vi.mock("@/lib/usage/quota", () => ({
  consumeDailyScanQuota: (userId: unknown) => mockConsumeDailyScanQuota(userId),
  getScanLimits: () => ({ userDailyLimit: 10, globalDailyLimit: 200 }),
}));

import { POST } from "@/app/api/receipts/scan/route";

function makeValidJpegRequest(filename = "IMG_RAHASIA_1234.JPG"): Request {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
  const formData = new FormData();
  const file = new File([jpeg.buffer.slice(0) as ArrayBuffer], filename, {
    type: "image/jpeg",
  });
  formData.append("file", file);

  return new Request("http://localhost:3000/api/receipts/scan", {
    method: "POST",
    body: formData,
  });
}

describe("POST /api/receipts/scan full Fase 1.3 flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireApiUser.mockResolvedValue({
      user: { id: "user-123", email: "rani@example.com" },
      errorResponse: null,
    });
    mockUpload.mockResolvedValue({ error: null });
    mockRemove.mockResolvedValue({ error: null });
    mockCreateSignedUrl.mockResolvedValue({
      data: { signedUrl: "https://example.supabase.co/signed/receipt.jpg" },
      error: null,
    });
    mockCreateReceiptDraft.mockResolvedValue({
      receiptId: "receipt-uuid-1",
    });
    mockFindCachedReceiptByHash.mockResolvedValue(null);
    mockFindLearnedCategoryForUser.mockResolvedValue(null);
    mockConsumeDailyScanQuota.mockResolvedValue({
      allowed: true,
      reason: "OK",
      userRemaining: 9,
      globalRemaining: 199,
    });
  });

  it("rejects unauthenticated requests with 401", async () => {
    mockRequireApiUser.mockResolvedValue({
      user: null,
      errorResponse: new Response(
        JSON.stringify({ error: { code: "UNAUTHORIZED", message: "No auth" } }),
        { status: 401 }
      ),
    });

    const response = await POST(makeValidJpegRequest());
    expect(response.status).toBe(401);
  });

  it("rejects spoofed image content even with image/jpeg mime type", async () => {
    const formData = new FormData();
    formData.append(
      "file",
      new File(["plain text"], "struk-palsu.jpg", { type: "image/jpeg" })
    );

    const request = new Request("http://localhost:3000/api/receipts/scan", {
      method: "POST",
      body: formData,
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it("uploads image, extracts receipt via mocked AI, and saves draft", async () => {
    mockExtractReceiptWithAi.mockResolvedValue({
      ok: true,
      data: {
        extraction: {
          is_receipt: true,
          merchant: "Indomaret",
          date: "2026-11-28",
          items: [
            { name: "Aqua 600ml", qty: 2, unit_price: 4000, subtotal: 8000 },
          ],
          subtotal: 8000,
          tax: 0,
          service_charge: 0,
          discount: 0,
          total: 8000,
          category: "Makanan & Minuman",
          confidence: 0.92,
          notes: null,
        },
        meta: {
          ai_model: "gemini-2.5-flash-lite",
          latency_ms: 950,
          retry_count: 0,
          escalated: false,
          fallback_used: null,
          image_hash: "b".repeat(64),
        },
        validation_warnings: [],
      },
    });

    const response = await POST(makeValidJpegRequest());
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      receiptId: string;
      status: string;
      fallbackMode: string | null;
      lowConfidence: boolean;
      signedUrl: string;
    };

    expect(body.receiptId).toBe("receipt-uuid-1");
    expect(body.status).toBe("draft");
    expect(body.fallbackMode).toBeNull();
    expect(body.lowConfidence).toBe(false);
    expect(body.signedUrl).toBe(
      "https://example.supabase.co/signed/receipt.jpg"
    );

    const savedArgs = mockCreateReceiptDraft.mock.calls[0]?.[1] as {
      imagePath: string;
      aiModel: string;
    };
    expect(savedArgs.imagePath).toMatch(/^user-123\/[0-9a-f-]+\.jpg$/);
    expect(savedArgs.imagePath).not.toContain("IMG_RAHASIA");
    expect(savedArgs.aiModel).toBe("gemini-2.5-flash-lite");
  });

  it("cleans up uploaded image and returns 422 when AI says is_receipt is false", async () => {
    mockExtractReceiptWithAi.mockResolvedValue({
      ok: true,
      data: {
        extraction: {
          is_receipt: false,
          merchant: null,
          date: null,
          items: [],
          subtotal: null,
          tax: 0,
          service_charge: 0,
          discount: 0,
          total: null,
          category: null,
          confidence: 0.95,
          notes: "Foto menunjukkan pemandangan luar ruangan",
        },
        meta: {
          ai_model: "gemini-2.5-flash-lite",
          latency_ms: 700,
          retry_count: 0,
          escalated: false,
          fallback_used: null,
          image_hash: "c".repeat(64),
        },
        validation_warnings: [],
      },
    });

    const response = await POST(makeValidJpegRequest());
    expect(response.status).toBe(422);

    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe("NOT_A_RECEIPT");
    expect(mockRemove).toHaveBeenCalledTimes(1);
    expect(mockCreateReceiptDraft).not.toHaveBeenCalled();
  });

  it("flags low confidence (< 0.6) in validationWarnings while keeping draft", async () => {
    mockExtractReceiptWithAi.mockResolvedValue({
      ok: true,
      data: {
        extraction: {
          is_receipt: true,
          merchant: "Warung Kopi",
          date: null,
          items: [],
          subtotal: null,
          tax: 0,
          service_charge: 0,
          discount: 0,
          total: 25000,
          category: "Makanan & Minuman",
          confidence: 0.45,
          notes: "Struk agak buram",
        },
        meta: {
          ai_model: "gemini-2.5-flash-lite",
          latency_ms: 820,
          retry_count: 0,
          escalated: false,
          fallback_used: null,
          image_hash: "d".repeat(64),
        },
        validation_warnings: [],
      },
    });

    const response = await POST(makeValidJpegRequest());
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      lowConfidence: boolean;
      validationWarnings: Array<{ code: string }>;
    };
    expect(body.lowConfidence).toBe(true);
    expect(
      body.validationWarnings.some((w) => w.code === "LOW_CONFIDENCE")
    ).toBe(true);
  });

  it("falls back gracefully to manual draft when AI returns 429 quota exceeded", async () => {
    mockExtractReceiptWithAi.mockResolvedValue({
      ok: false,
      code: "AI_QUOTA_EXCEEDED",
      message:
        "Kuota AI penyedia sedang penuh. Foto tetap tersimpan untuk pencatatan manual.",
    });

    const response = await POST(makeValidJpegRequest());
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      receiptId: string;
      fallbackMode: string | null;
      signedUrl: string;
    };
    expect(body.receiptId).toBe("receipt-uuid-1");
    expect(body.fallbackMode).toBe("manual");
    expect(body.signedUrl).toBe(
      "https://example.supabase.co/signed/receipt.jpg"
    );
    expect(mockCreateReceiptDraft).toHaveBeenCalledTimes(1);
    const savedArgs = mockCreateReceiptDraft.mock.calls[0]?.[1] as {
      imageHash: string | null;
      aiModel: string | null;
    };
    expect(savedArgs.imageHash).toBeNull();
    expect(savedArgs.aiModel).toBeNull();
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it("computes and persists business validation_warnings when totals mismatch", async () => {
    mockExtractReceiptWithAi.mockResolvedValue({
      ok: true,
      data: {
        extraction: {
          is_receipt: true,
          merchant: "Alfamart",
          date: "2026-11-20",
          items: [
            { name: "Teh Botol", qty: 2, unit_price: 4000, subtotal: 8000 },
          ],
          subtotal: 8000,
          tax: 0,
          service_charge: 0,
          discount: 0,
          total: 12000,
          category: "Makanan & Minuman",
          confidence: 0.91,
          notes: null,
        },
        meta: {
          ai_model: "gemini-2.5-flash-lite",
          latency_ms: 880,
          retry_count: 0,
          escalated: false,
          fallback_used: null,
          image_hash: "e".repeat(64),
        },
        validation_warnings: [],
      },
    });

    const response = await POST(makeValidJpegRequest());
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      validationWarnings: Array<{ code: string; difference?: number }>;
    };
    const mismatch = body.validationWarnings.find(
      (w) => w.code === "TOTAL_MISMATCH"
    );
    expect(mismatch).toBeDefined();
    expect(mismatch?.difference).toBe(4000);

    const savedArgs = mockCreateReceiptDraft.mock.calls[0]?.[1] as {
      validationWarnings: Array<{ code: string }>;
    };
    expect(
      savedArgs.validationWarnings.some((w) => w.code === "TOTAL_MISMATCH")
    ).toBe(true);
  });

  it("returns cached receipt on identical image_hash without burning quota or calling AI", async () => {
    mockFindCachedReceiptByHash.mockResolvedValue({
      id: "cached-receipt-99",
      status: "confirmed",
      image_path: "user-123/existing.jpg",
      validation_warnings: [],
    });

    const response = await POST(makeValidJpegRequest());
    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      receiptId: string;
      status: string;
      cached: boolean;
    };
    expect(body.receiptId).toBe("cached-receipt-99");
    expect(body.status).toBe("confirmed");
    expect(body.cached).toBe(true);
    expect(mockConsumeDailyScanQuota).not.toHaveBeenCalled();
    expect(mockUpload).not.toHaveBeenCalled();
    expect(mockExtractReceiptWithAi).not.toHaveBeenCalled();
  });

  it("returns 429 RATE_LIMIT_EXCEEDED when user daily limit is reached", async () => {
    mockConsumeDailyScanQuota.mockResolvedValue({
      allowed: false,
      reason: "USER_LIMIT_REACHED",
      userRemaining: 0,
      globalRemaining: 120,
    });

    const response = await POST(makeValidJpegRequest());
    expect(response.status).toBe(429);

    const body = (await response.json()) as {
      error: { code: string; message: string };
    };
    expect(body.error.code).toBe("RATE_LIMIT_EXCEEDED");
    expect(body.error.message).toContain("10 scan per hari");
    expect(mockUpload).not.toHaveBeenCalled();
    expect(mockExtractReceiptWithAi).not.toHaveBeenCalled();
  });

  it("returns 429 RATE_LIMIT_EXCEEDED when global daily limit is reached", async () => {
    mockConsumeDailyScanQuota.mockResolvedValue({
      allowed: false,
      reason: "GLOBAL_LIMIT_REACHED",
      userRemaining: 8,
      globalRemaining: 0,
    });

    const response = await POST(makeValidJpegRequest());
    expect(response.status).toBe(429);

    const body = (await response.json()) as {
      error: { code: string; message: string };
    };
    expect(body.error.code).toBe("RATE_LIMIT_EXCEEDED");
    expect(body.error.message).toContain("sistem sedang penuh");
    expect(mockUpload).not.toHaveBeenCalled();
    expect(mockExtractReceiptWithAi).not.toHaveBeenCalled();
  });

  it("applies learned category override while preserving original AI extraction", async () => {
    mockFindLearnedCategoryForUser.mockResolvedValue({
      category: "Tagihan & Utilitas",
      matchedReceipts: 2,
      correctedCount: 2,
      source: "user_correction",
    });
    mockExtractReceiptWithAi.mockResolvedValue({
      ok: true,
      data: {
        extraction: {
          is_receipt: true,
          merchant: "Tokopedia",
          date: "2026-12-10",
          items: [
            {
              name: "Token Listrik PLN",
              qty: 1,
              unit_price: 100000,
              subtotal: 100000,
            },
          ],
          subtotal: 100000,
          tax: 0,
          service_charge: 0,
          discount: 0,
          total: 100000,
          category: "Belanja Online/Fashion",
          confidence: 0.93,
          notes: null,
        },
        meta: {
          ai_model: "gemini-3.5-flash-lite",
          latency_ms: 910,
          retry_count: 0,
          escalated: false,
          fallback_used: null,
          image_hash: "f".repeat(64),
        },
        validation_warnings: [],
      },
    });

    const response = await POST(makeValidJpegRequest());
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      extraction: { category: string };
      learnedCategory: {
        category: string;
        previousAiCategory: string;
        source: string;
      } | null;
      validationWarnings: Array<{ code: string }>;
    };

    // Original AI extraction remains untouched for honest feedback tracking
    expect(body.extraction.category).toBe("Belanja Online/Fashion");
    expect(body.learnedCategory).toEqual({
      category: "Tagihan & Utilitas",
      previousAiCategory: "Belanja Online/Fashion",
      source: "user_correction",
      matchedReceipts: 2,
      correctedCount: 2,
    });
    expect(
      body.validationWarnings.some((w) => w.code === "CATEGORY_LEARNED")
    ).toBe(true);

    const savedArgs = mockCreateReceiptDraft.mock.calls[0]?.[1] as {
      categoryOverride: string | null;
      extraction: { category: string };
    };
    expect(savedArgs.categoryOverride).toBe("Tagihan & Utilitas");
    expect(savedArgs.extraction.category).toBe("Belanja Online/Fashion");
  });
});
