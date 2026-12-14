import {
  RECEIPT_CATEGORIES,
  type ReceiptCategory,
  type ValidationWarning,
} from "@/lib/ai/schemas";

export interface HistoricalCategorySample {
  merchant: string | null;
  category: ReceiptCategory | null;
  ai_raw_json: unknown;
  confirmed_at: string | null;
  created_at: string;
}

export interface LearnedCategoryResult {
  category: ReceiptCategory;
  matchedReceipts: number;
  correctedCount: number;
  source: "user_correction" | "user_history";
}

export interface ResolvedDraftCategory {
  category: ReceiptCategory | null;
  applied: boolean;
  previousAiCategory: ReceiptCategory | null;
  learned: LearnedCategoryResult | null;
  warning: ValidationWarning | null;
}

const VALID_CATEGORIES = new Set<string>(RECEIPT_CATEGORIES);
const LEGAL_PREFIXES = new Set(["pt", "cv", "ud", "pd", "fa"]);
const LEGAL_SUFFIXES = new Set(["tbk", "persero", "ltd", "inc"]);

export function normalizeMerchantKey(
  merchant: string | null | undefined
): string {
  if (!merchant) {
    return "";
  }
  return merchant
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function stripMerchantLegalTokens(normalizedMerchant: string): string {
  if (!normalizedMerchant) {
    return "";
  }
  const tokens = normalizedMerchant.split(" ").filter(Boolean);

  while (tokens.length > 1 && LEGAL_PREFIXES.has(tokens[0] ?? "")) {
    tokens.shift();
  }
  while (
    tokens.length > 1 &&
    LEGAL_SUFFIXES.has(tokens[tokens.length - 1] ?? "")
  ) {
    tokens.pop();
  }

  return tokens.join(" ");
}

export function extractAiPredictedCategory(
  aiRawJson: unknown
): ReceiptCategory | null {
  if (!aiRawJson || typeof aiRawJson !== "object") {
    return null;
  }
  const rawCategory = (aiRawJson as { category?: unknown }).category;
  if (typeof rawCategory === "string" && VALID_CATEGORIES.has(rawCategory)) {
    return rawCategory as ReceiptCategory;
  }
  return null;
}

/**
 * Infers the user's preferred category for a merchant from their confirmed
 * receipt history. Prioritizes categories the user actively corrected from AI
 * predictions, with tie-breaking by total confirmations and recency.
 */
export function inferLearnedCategory(
  merchant: string | null | undefined,
  history: HistoricalCategorySample[]
): LearnedCategoryResult | null {
  const targetExact = normalizeMerchantKey(merchant);
  if (!targetExact) {
    return null;
  }

  const validRows = history.filter(
    (row): row is HistoricalCategorySample & { category: ReceiptCategory } =>
      row.category !== null &&
      VALID_CATEGORIES.has(row.category) &&
      normalizeMerchantKey(row.merchant).length > 0
  );

  let matchedRows = validRows.filter(
    (row) => normalizeMerchantKey(row.merchant) === targetExact
  );

  if (matchedRows.length === 0) {
    const targetCanonical = stripMerchantLegalTokens(targetExact);
    if (targetCanonical.length >= 3) {
      matchedRows = validRows.filter(
        (row) =>
          stripMerchantLegalTokens(normalizeMerchantKey(row.merchant)) ===
          targetCanonical
      );
    }
  }

  if (matchedRows.length === 0) {
    return null;
  }

  const statsByCategory = new Map<
    ReceiptCategory,
    {
      category: ReceiptCategory;
      totalCount: number;
      correctedCount: number;
      latestTimestamp: string;
    }
  >();

  for (const row of matchedRows) {
    const aiCategory = extractAiPredictedCategory(row.ai_raw_json);
    const wasCorrected = aiCategory !== null && aiCategory !== row.category;
    const timestamp = row.confirmed_at ?? row.created_at;

    const current = statsByCategory.get(row.category) ?? {
      category: row.category,
      totalCount: 0,
      correctedCount: 0,
      latestTimestamp: "",
    };

    current.totalCount += 1;
    if (wasCorrected) {
      current.correctedCount += 1;
    }
    if (timestamp > current.latestTimestamp) {
      current.latestTimestamp = timestamp;
    }

    statsByCategory.set(row.category, current);
  }

  const candidates = Array.from(statsByCategory.values());
  const correctedCandidates = candidates.filter((c) => c.correctedCount > 0);
  const pool =
    correctedCandidates.length > 0 ? correctedCandidates : candidates;

  pool.sort((a, b) => {
    if (b.correctedCount !== a.correctedCount) {
      return b.correctedCount - a.correctedCount;
    }
    if (b.totalCount !== a.totalCount) {
      return b.totalCount - a.totalCount;
    }
    return b.latestTimestamp.localeCompare(a.latestTimestamp);
  });

  const winner = pool[0];
  if (!winner) {
    return null;
  }

  return {
    category: winner.category,
    matchedReceipts: winner.totalCount,
    correctedCount: winner.correctedCount,
    source: winner.correctedCount > 0 ? "user_correction" : "user_history",
  };
}

/**
 * Decides whether a learned category should override or fill AI's draft category.
 * Applies immediately when AI returns null, when the user explicitly corrected
 * AI on this merchant before, or when the user confirmed the same category >= 2 times.
 */
export function resolveDraftCategory(
  aiCategory: ReceiptCategory | null,
  learned: LearnedCategoryResult | null
): ResolvedDraftCategory {
  if (!learned) {
    return {
      category: aiCategory,
      applied: false,
      previousAiCategory: aiCategory,
      learned: null,
      warning: null,
    };
  }

  const shouldFillNull = aiCategory === null;
  const shouldOverrideAi =
    aiCategory !== null &&
    learned.category !== aiCategory &&
    (learned.source === "user_correction" || learned.matchedReceipts >= 2);

  if (!shouldFillNull && !shouldOverrideAi) {
    return {
      category: aiCategory,
      applied: false,
      previousAiCategory: aiCategory,
      learned,
      warning: null,
    };
  }

  let message: string;
  if (shouldFillNull) {
    message = `Kategori diisi otomatis ke "${learned.category}" berdasarkan riwayat Anda untuk toko ini (${learned.matchedReceipts} struk sebelumnya).`;
  } else if (learned.source === "user_correction") {
    message = `Kategori disesuaikan otomatis ke "${learned.category}" (tebakan awal AI: "${aiCategory}") berdasarkan ${learned.correctedCount} koreksi Anda untuk toko ini.`;
  } else {
    message = `Kategori disesuaikan otomatis ke "${learned.category}" (tebakan awal AI: "${aiCategory}") berdasarkan ${learned.matchedReceipts} struk tersimpan Anda untuk toko ini.`;
  }

  return {
    category: learned.category,
    applied: true,
    previousAiCategory: aiCategory,
    learned,
    warning: {
      code: "CATEGORY_LEARNED",
      field: "category",
      message,
    },
  };
}
