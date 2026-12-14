import { describe, expect, it } from "vitest";
import {
  extractAiPredictedCategory,
  inferLearnedCategory,
  normalizeMerchantKey,
  resolveDraftCategory,
  stripMerchantLegalTokens,
  type HistoricalCategorySample,
} from "@/lib/ai/category-learning";

function makeSample(
  overrides: Partial<HistoricalCategorySample>
): HistoricalCategorySample {
  return {
    merchant: "Kopi Kenangan",
    category: "Makanan & Minuman",
    ai_raw_json: { category: "Belanja Harian" },
    confirmed_at: "2026-12-10T10:00:00Z",
    created_at: "2026-12-10T09:59:00Z",
    ...overrides,
  };
}

describe("category-learning helpers", () => {
  it("normalizes merchant names and strips Indonesian legal tokens safely", () => {
    expect(normalizeMerchantKey("  PT. Alfamart - Tbk! ")).toBe(
      "pt alfamart tbk"
    );
    expect(stripMerchantLegalTokens("pt alfamart tbk")).toBe("alfamart");
    expect(stripMerchantLegalTokens("cv warung jaya")).toBe("warung jaya");
    // Single-token legal word is never stripped to empty
    expect(stripMerchantLegalTokens("pt")).toBe("pt");
  });

  it("extracts valid AI predicted category and ignores unknown values", () => {
    expect(extractAiPredictedCategory({ category: "Makanan & Minuman" })).toBe(
      "Makanan & Minuman"
    );
    expect(extractAiPredictedCategory({ category: "Invalid Cat" })).toBeNull();
    expect(extractAiPredictedCategory(null)).toBeNull();
  });

  it("prioritizes user-corrected category over uncorrected AI-agreed history", () => {
    const history: HistoricalCategorySample[] = [
      makeSample({
        merchant: "Tokopedia",
        category: "Belanja Online/Fashion",
        ai_raw_json: { category: "Belanja Online/Fashion" },
        confirmed_at: "2026-12-01T10:00:00Z",
      }),
      makeSample({
        merchant: "Tokopedia",
        category: "Belanja Online/Fashion",
        ai_raw_json: { category: "Belanja Online/Fashion" },
        confirmed_at: "2026-12-02T10:00:00Z",
      }),
      makeSample({
        merchant: "TOKOPEDIA!",
        category: "Tagihan & Utilitas",
        ai_raw_json: { category: "Belanja Online/Fashion" },
        confirmed_at: "2026-12-05T10:00:00Z",
      }),
    ];

    const learned = inferLearnedCategory("Tokopedia", history);
    expect(learned).toEqual({
      category: "Tagihan & Utilitas",
      matchedReceipts: 1,
      correctedCount: 1,
      source: "user_correction",
    });
  });

  it("falls back to canonical merchant matching when legal prefix/suffix differs", () => {
    const history: HistoricalCategorySample[] = [
      makeSample({
        merchant: "PT. Sumber Alfaria Trijaya Tbk",
        category: "Belanja Harian",
        ai_raw_json: { category: "Lainnya" },
      }),
    ];

    const learned = inferLearnedCategory("Sumber Alfaria Trijaya", history);
    expect(learned?.category).toBe("Belanja Harian");
    expect(learned?.source).toBe("user_correction");
  });

  it("breaks ties by most recent confirmed timestamp", () => {
    const history: HistoricalCategorySample[] = [
      makeSample({
        merchant: "Apotek K-24",
        category: "Belanja Harian",
        ai_raw_json: { category: "Lainnya" },
        confirmed_at: "2026-12-01T08:00:00Z",
      }),
      makeSample({
        merchant: "Apotek K-24",
        category: "Kesehatan",
        ai_raw_json: { category: "Lainnya" },
        confirmed_at: "2026-12-12T08:00:00Z",
      }),
    ];

    const learned = inferLearnedCategory("Apotek K-24", history);
    expect(learned?.category).toBe("Kesehatan");
    expect(learned?.correctedCount).toBe(1);
  });

  it("applies learned category on user correction, null AI category, or >=2 consistent confirmations", () => {
    // 1. User correction overrides differing AI guess immediately
    const overridden = resolveDraftCategory("Lainnya", {
      category: "Tagihan & Utilitas",
      matchedReceipts: 1,
      correctedCount: 1,
      source: "user_correction",
    });
    expect(overridden.applied).toBe(true);
    expect(overridden.category).toBe("Tagihan & Utilitas");
    expect(overridden.warning?.code).toBe("CATEGORY_LEARNED");
    expect(overridden.warning?.message).toContain("Tagihan & Utilitas");

    // 2. Null AI category gets filled from single user_history receipt
    const filled = resolveDraftCategory(null, {
      category: "Makanan & Minuman",
      matchedReceipts: 1,
      correctedCount: 0,
      source: "user_history",
    });
    expect(filled.applied).toBe(true);
    expect(filled.category).toBe("Makanan & Minuman");
    expect(filled.warning?.code).toBe("CATEGORY_LEARNED");

    // 3. Single uncorrected history does not override a differing AI guess
    const keptAi = resolveDraftCategory("Kesehatan", {
      category: "Belanja Harian",
      matchedReceipts: 1,
      correctedCount: 0,
      source: "user_history",
    });
    expect(keptAi.applied).toBe(false);
    expect(keptAi.category).toBe("Kesehatan");
    expect(keptAi.warning).toBeNull();

    // 4. >= 2 consistent confirmations override a sudden AI drift
    const overriddenByHabit = resolveDraftCategory("Lainnya", {
      category: "Belanja Harian",
      matchedReceipts: 2,
      correctedCount: 0,
      source: "user_history",
    });
    expect(overriddenByHabit.applied).toBe(true);
    expect(overriddenByHabit.category).toBe("Belanja Harian");

    // 5. No override or warning when AI already matches learned category
    const alreadyMatching = resolveDraftCategory("Makanan & Minuman", {
      category: "Makanan & Minuman",
      matchedReceipts: 3,
      correctedCount: 2,
      source: "user_correction",
    });
    expect(alreadyMatching.applied).toBe(false);
    expect(alreadyMatching.warning).toBeNull();
  });
});
