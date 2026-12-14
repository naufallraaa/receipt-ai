import { afterEach, describe, expect, it, vi } from "vitest";
import { extractReceiptWithAi } from "@/lib/ai/client";
import {
  InternalExtractResponseSchema,
  ReceiptExtractionSchema,
} from "@/lib/ai/schemas";

function buildValidExtraction() {
  return {
    is_receipt: true,
    merchant: "Indomaret",
    date: "2026-11-28",
    items: [
      {
        name: "Aqua 600ml",
        qty: 2,
        unit_price: 4000,
        subtotal: 8000,
      },
    ],
    subtotal: 8000,
    tax: 0,
    service_charge: 0,
    discount: 0,
    total: 8000,
    category: "Makanan & Minuman",
    confidence: 0.92,
    notes: null,
  };
}

describe("ReceiptExtractionSchema contract", () => {
  it("accepts valid receipt extraction and normalizes optional null charges to 0", () => {
    const input = {
      ...buildValidExtraction(),
      tax: null,
      service_charge: undefined,
      discount: null,
    };

    const parsed = ReceiptExtractionSchema.safeParse(input);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.tax).toBe(0);
      expect(parsed.data.service_charge).toBe(0);
      expect(parsed.data.discount).toBe(0);
    }
  });

  it("rejects missing required fields", () => {
    const parsed = ReceiptExtractionSchema.safeParse({
      merchant: "Alfamart",
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects wrong field types such as formatted string amounts or float qty", () => {
    const stringTotal = ReceiptExtractionSchema.safeParse({
      ...buildValidExtraction(),
      total: "12.500",
    });
    expect(stringTotal.success).toBe(false);

    const floatQty = ReceiptExtractionSchema.safeParse({
      ...buildValidExtraction(),
      items: [{ name: "Beras", qty: 1.5, unit_price: 10000, subtotal: 15000 }],
    });
    expect(floatQty.success).toBe(false);
  });

  it("rejects negative amounts and zero item qty", () => {
    const negTotal = ReceiptExtractionSchema.safeParse({
      ...buildValidExtraction(),
      total: -8000,
    });
    expect(negTotal.success).toBe(false);

    const negTax = ReceiptExtractionSchema.safeParse({
      ...buildValidExtraction(),
      tax: -100,
    });
    expect(negTax.success).toBe(false);

    const zeroQty = ReceiptExtractionSchema.safeParse({
      ...buildValidExtraction(),
      items: [{ name: "Aqua", qty: 0, unit_price: 4000, subtotal: 0 }],
    });
    expect(zeroQty.success).toBe(false);
  });

  it("rejects categories outside the fixed list and non-ISO dates", () => {
    const badCategory = ReceiptExtractionSchema.safeParse({
      ...buildValidExtraction(),
      category: "Kripto",
    });
    expect(badCategory.success).toBe(false);

    const badDate = ReceiptExtractionSchema.safeParse({
      ...buildValidExtraction(),
      date: "28-11-2026",
    });
    expect(badDate.success).toBe(false);

    const badConfidence = ReceiptExtractionSchema.safeParse({
      ...buildValidExtraction(),
      confidence: 1.5,
    });
    expect(badConfidence.success).toBe(false);
  });

  it("validates complete FastAPI internal response envelope", () => {
    const parsed = InternalExtractResponseSchema.safeParse({
      extraction: buildValidExtraction(),
      meta: {
        ai_model: "gemini-2.5-flash-lite",
        latency_ms: 1450,
        retry_count: 0,
        escalated: false,
        fallback_used: null,
        image_hash: "a".repeat(64),
      },
      validation_warnings: [],
    });
    expect(parsed.success).toBe(true);
  });
});

describe("extractReceiptWithAi upstream headers", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
  });

  it("sends Authorization Bearer header when AI_SERVICE_BEARER_TOKEN is configured for private HF Spaces", async () => {
    process.env.AI_SERVICE_URL = "https://user-receipt-worker.hf.space/";
    process.env.INTERNAL_SERVICE_KEY = "shared-internal-secret";
    process.env.AI_SERVICE_BEARER_TOKEN = "hf_read_token_123";

    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          extraction: buildValidExtraction(),
          meta: {
            ai_model: "gemini-3.5-flash-lite",
            latency_ms: 820,
            retry_count: 0,
            escalated: false,
            fallback_used: null,
            image_hash: "a".repeat(64),
          },
          validation_warnings: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", mockFetch);

    const result = await extractReceiptWithAi({
      bytes: new Uint8Array([0xff, 0xd8, 0xff]),
      mimeType: "image/jpeg",
      filename: "receipt.jpg",
    });

    expect(result.ok).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0] as [
      string,
      { headers: Record<string, string> },
    ];
    expect(url).toBe(
      "https://user-receipt-worker.hf.space/internal/v1/extract"
    );
    expect(init.headers["X-Internal-API-Key"]).toBe("shared-internal-secret");
    expect(init.headers.Authorization).toBe("Bearer hf_read_token_123");
  });

  it("omits Authorization header when AI_SERVICE_BEARER_TOKEN is empty", async () => {
    process.env.AI_SERVICE_URL = "https://user-receipt-worker.hf.space";
    process.env.INTERNAL_SERVICE_KEY = "shared-internal-secret";
    delete process.env.AI_SERVICE_BEARER_TOKEN;

    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          extraction: buildValidExtraction(),
          meta: {
            ai_model: "gemini-3.5-flash-lite",
            latency_ms: 750,
            retry_count: 0,
            escalated: false,
            fallback_used: null,
            image_hash: "b".repeat(64),
          },
          validation_warnings: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", mockFetch);

    const result = await extractReceiptWithAi({
      bytes: new Uint8Array([0xff, 0xd8, 0xff]),
      mimeType: "image/jpeg",
      filename: "receipt.jpg",
    });

    expect(result.ok).toBe(true);
    const [, init] = mockFetch.mock.calls[0] as [
      string,
      { headers: Record<string, string> },
    ];
    expect(init.headers["X-Internal-API-Key"]).toBe("shared-internal-secret");
    expect(init.headers.Authorization).toBeUndefined();
  });
});
