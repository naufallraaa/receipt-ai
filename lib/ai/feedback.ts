import type { SupabaseClient } from "@supabase/supabase-js";
import { ReceiptExtractionSchema } from "@/lib/ai/schemas";
import { normalizeMerchantForMatch } from "@/lib/db/receipts";

export interface FeedbackReceiptRow {
  id: string;
  merchant: string | null;
  purchase_date: string | null;
  subtotal: number | null;
  tax: number;
  service_charge: number;
  discount: number;
  total: number | null;
  category: string | null;
  ai_model: string | null;
  ai_raw_json: unknown;
  confirmed_at: string | null;
}

export interface FeedbackCorrectionPair {
  receipt_id: string;
  ai_model: string | null;
  confirmed_at: string | null;
  edited_fields: Array<"merchant" | "date" | "total" | "category">;
  ai_prediction: {
    merchant: string | null;
    date: string | null;
    subtotal: number | null;
    tax: number;
    service_charge: number;
    discount: number;
    total: number | null;
    category: string | null;
  };
  user_corrected: {
    merchant: string | null;
    date: string | null;
    subtotal: number | null;
    tax: number;
    service_charge: number;
    discount: number;
    total: number | null;
    category: string | null;
  };
}

export interface FeedbackSummary {
  evaluatedReceipts: number;
  correctedReceipts: number;
  unchangedTotalRatePct: number;
  avgEditsPerReceipt: number;
  fieldAccuracy: {
    merchantPct: number;
    datePct: number;
    totalPct: number;
    categoryPct: number;
  };
  correctionPairs: FeedbackCorrectionPair[];
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function toPct(matches: number, total: number): number {
  if (total === 0) {
    return 0;
  }
  return roundOneDecimal((matches / total) * 100);
}

/**
 * Compares original AI predictions (`ai_raw_json`) against final confirmed user
 * corrections to measure live product accuracy (PRD 17) and collect few-shot pairs.
 */
export function computeFeedbackSummary(
  rows: FeedbackReceiptRow[]
): FeedbackSummary {
  let evaluatedReceipts = 0;
  let merchantMatches = 0;
  let dateMatches = 0;
  let totalMatches = 0;
  let categoryMatches = 0;
  let totalFieldEdits = 0;
  const correctionPairs: FeedbackCorrectionPair[] = [];

  for (const row of rows) {
    const parsedAi = ReceiptExtractionSchema.safeParse(row.ai_raw_json);
    if (!parsedAi.success) {
      continue;
    }

    evaluatedReceipts += 1;
    const ai = parsedAi.data;
    const editedFields: Array<"merchant" | "date" | "total" | "category"> = [];

    const merchantMatched =
      normalizeMerchantForMatch(ai.merchant) ===
      normalizeMerchantForMatch(row.merchant);
    if (merchantMatched) {
      merchantMatches += 1;
    } else {
      editedFields.push("merchant");
    }

    const dateMatched = ai.date === row.purchase_date;
    if (dateMatched) {
      dateMatches += 1;
    } else {
      editedFields.push("date");
    }

    const totalMatched = ai.total === row.total;
    if (totalMatched) {
      totalMatches += 1;
    } else {
      editedFields.push("total");
    }

    const categoryMatched = ai.category === row.category;
    if (categoryMatched) {
      categoryMatches += 1;
    } else {
      editedFields.push("category");
    }

    totalFieldEdits += editedFields.length;

    if (editedFields.length > 0) {
      correctionPairs.push({
        receipt_id: row.id,
        ai_model: row.ai_model,
        confirmed_at: row.confirmed_at,
        edited_fields: editedFields,
        ai_prediction: {
          merchant: ai.merchant,
          date: ai.date,
          subtotal: ai.subtotal,
          tax: ai.tax,
          service_charge: ai.service_charge,
          discount: ai.discount,
          total: ai.total,
          category: ai.category,
        },
        user_corrected: {
          merchant: row.merchant,
          date: row.purchase_date,
          subtotal: row.subtotal,
          tax: row.tax,
          service_charge: row.service_charge,
          discount: row.discount,
          total: row.total,
          category: row.category,
        },
      });
    }
  }

  return {
    evaluatedReceipts,
    correctedReceipts: correctionPairs.length,
    unchangedTotalRatePct: toPct(totalMatches, evaluatedReceipts),
    avgEditsPerReceipt:
      evaluatedReceipts > 0
        ? roundOneDecimal(totalFieldEdits / evaluatedReceipts)
        : 0,
    fieldAccuracy: {
      merchantPct: toPct(merchantMatches, evaluatedReceipts),
      datePct: toPct(dateMatches, evaluatedReceipts),
      totalPct: toPct(totalMatches, evaluatedReceipts),
      categoryPct: toPct(categoryMatches, evaluatedReceipts),
    },
    correctionPairs,
  };
}

export async function getFeedbackSummaryForUser(
  supabase: SupabaseClient,
  userId: string
): Promise<FeedbackSummary> {
  const { data, error } = await supabase
    .from("receipts")
    .select(
      "id, merchant, purchase_date, subtotal, tax, service_charge, discount, total, category, ai_model, ai_raw_json, confirmed_at"
    )
    .eq("user_id", userId)
    .eq("status", "confirmed")
    .not("ai_raw_json", "is", null)
    .order("confirmed_at", { ascending: false })
    .limit(500);

  if (error) {
    throw new Error(`Gagal menghitung statistik akurasi AI: ${error.message}`);
  }

  return computeFeedbackSummary((data ?? []) as FeedbackReceiptRow[]);
}
