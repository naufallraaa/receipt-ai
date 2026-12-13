import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { ReceiptExtractionSchema } from "@/lib/ai/schemas";
import {
  getDemoReceiptSampleById,
  getDemoReceiptSamples,
} from "@/lib/demo/samples";

describe("Demo receipt samples", () => {
  const referenceDate = new Date("2026-12-13T10:00:00+07:00");

  it("provides 3 pre-cached samples that satisfy ReceiptExtractionSchema", () => {
    const samples = getDemoReceiptSamples(referenceDate);
    expect(samples).toHaveLength(3);

    for (const sample of samples) {
      const parsed = ReceiptExtractionSchema.safeParse(sample.extraction);
      expect(parsed.success).toBe(true);
      expect(sample.imageUrl.startsWith("/demo/")).toBe(true);
    }
  });

  it("includes a clean sample with 0 warnings and a blurry sample with validation warnings", () => {
    const clean = getDemoReceiptSampleById("minimarket-harian", referenceDate);
    expect(clean).not.toBeNull();
    expect(clean?.validationWarnings).toEqual([]);

    const blurry = getDemoReceiptSampleById("warung-buram", referenceDate);
    expect(blurry).not.toBeNull();
    const codes = blurry?.validationWarnings.map((w) => w.code) ?? [];
    expect(codes).toContain("MISSING_FIELD");
    expect(codes).toContain("TOTAL_MISMATCH");
  });
});

describe("GET /api/demo/samples", () => {
  it("returns all cached samples without consuming quota", async () => {
    const { GET } = await import("@/app/api/demo/samples/route");
    const response = await GET(
      new NextRequest("http://localhost:3000/api/demo/samples")
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.cached).toBe(true);
    expect(body.quotaUsed).toBe(0);
    expect(body.samples).toHaveLength(3);
  });

  it("returns a single sample by id and 404 for unknown id", async () => {
    const { GET } = await import("@/app/api/demo/samples/route");

    const foundRes = await GET(
      new NextRequest("http://localhost:3000/api/demo/samples?id=kedai-kopi")
    );
    expect(foundRes.status).toBe(200);
    const foundBody = await foundRes.json();
    expect(foundBody.sample.id).toBe("kedai-kopi");

    const missingRes = await GET(
      new NextRequest("http://localhost:3000/api/demo/samples?id=tidak-ada")
    );
    expect(missingRes.status).toBe(404);
  });
});
