import { z } from "zod";

export const EVAL_CATEGORIES = [
  "Makanan & Minuman",
  "Belanja Harian",
  "Transportasi",
  "Kesehatan",
  "Hiburan",
  "Tagihan & Utilitas",
  "Pendidikan",
  "Belanja Online/Fashion",
  "Lainnya",
] as const;

export const GroundTruthItemSchema = z.object({
  name: z.string().trim().min(1),
  qty: z.number().int().min(1),
  unit_price: z.number().int().min(0).nullable(),
  subtotal: z.number().int().min(0).nullable(),
});

export const GroundTruthReceiptSchema = z.object({
  id: z.string().trim().min(1),
  image_file: z.string().trim().min(1),
  is_receipt: z.boolean().default(true),
  merchant: z.string().nullable(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  items: z.array(GroundTruthItemSchema).default([]),
  subtotal: z.number().int().min(0).nullable().optional(),
  tax: z.number().int().min(0).default(0),
  service_charge: z.number().int().min(0).default(0),
  discount: z.number().int().min(0).default(0),
  total: z.number().int().min(0).nullable(),
  category: z.enum(EVAL_CATEGORIES).nullable(),
  tags: z.array(z.string()).default([]),
});

export type GroundTruthReceipt = z.infer<typeof GroundTruthReceiptSchema>;
export type EvalItem = z.infer<typeof GroundTruthItemSchema>;

export interface PredictedReceipt {
  is_receipt: boolean;
  merchant: string | null;
  date: string | null;
  items: EvalItem[];
  subtotal: number | null;
  tax: number;
  service_charge: number;
  discount: number;
  total: number | null;
  category: string | null;
  confidence: number;
}

export interface SampleEvalResult {
  id: string;
  ok: boolean;
  error?: string;
  latencyMs: number;
  escalated: boolean;
  fallbackUsed: string | null;
  merchantMatch: boolean;
  dateMatch: boolean;
  totalMatch: boolean;
  categoryMatch: boolean;
  itemPrecision: number;
  itemRecall: number;
  itemF1: number;
  itemPriceMatchRate: number;
  validationPassed: boolean;
}

export interface EvalProfileReport {
  profile: string;
  model: string;
  sampleCount: number;
  successCount: number;
  merchantAccuracyPct: number;
  dateAccuracyPct: number;
  totalAccuracyPct: number;
  categoryAccuracyPct: number;
  itemPrecisionPct: number;
  itemRecallPct: number;
  itemF1Pct: number;
  itemPriceMatchPct: number;
  validationPassPct: number;
  escalationRatePct: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  estimatedCostPerReceiptUsd: number;
}

export function normalizeText(value: string | null | undefined): string {
  if (!value) {
    return "";
  }
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isMerchantMatch(
  expected: string | null,
  predicted: string | null
): boolean {
  if (expected === null && predicted === null) {
    return true;
  }
  if (expected === null || predicted === null) {
    return false;
  }
  return normalizeText(expected) === normalizeText(predicted);
}

function tokenJaccard(a: string, b: string): number {
  const setA = new Set(a.split(" ").filter(Boolean));
  const setB = new Set(b.split(" ").filter(Boolean));
  if (setA.size === 0 && setB.size === 0) {
    return 1;
  }
  if (setA.size === 0 || setB.size === 0) {
    return 0;
  }
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) {
      intersection += 1;
    }
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function scoreItems(
  expectedItems: EvalItem[],
  predictedItems: EvalItem[]
): {
  precision: number;
  recall: number;
  f1: number;
  priceMatchRate: number;
} {
  if (expectedItems.length === 0 && predictedItems.length === 0) {
    return { precision: 1, recall: 1, f1: 1, priceMatchRate: 1 };
  }
  if (expectedItems.length === 0 || predictedItems.length === 0) {
    return { precision: 0, recall: 0, f1: 0, priceMatchRate: 0 };
  }

  const usedPredicted = new Set<number>();
  let matchedCount = 0;
  let priceMatchedCount = 0;

  for (const exp of expectedItems) {
    const normExp = normalizeText(exp.name);
    let bestIdx = -1;
    let bestScore = 0;

    for (let i = 0; i < predictedItems.length; i += 1) {
      if (usedPredicted.has(i)) {
        continue;
      }
      const pred = predictedItems[i];
      if (!pred) {
        continue;
      }
      const normPred = normalizeText(pred.name);
      const jaccard = tokenJaccard(normExp, normPred);
      const contains =
        normExp.length >= 4 &&
        normPred.length >= 4 &&
        (normExp.includes(normPred) || normPred.includes(normExp));
      const score = contains ? Math.max(jaccard, 0.85) : jaccard;

      if (score >= 0.6 && score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    if (bestIdx >= 0) {
      usedPredicted.add(bestIdx);
      matchedCount += 1;
      const matchedPred = predictedItems[bestIdx];
      if (matchedPred && matchedPred.subtotal === exp.subtotal) {
        priceMatchedCount += 1;
      }
    }
  }

  const precision = matchedCount / predictedItems.length;
  const recall = matchedCount / expectedItems.length;
  const f1 =
    precision + recall > 0
      ? (2 * precision * recall) / (precision + recall)
      : 0;
  const priceMatchRate =
    matchedCount > 0 ? priceMatchedCount / matchedCount : 0;

  return { precision, recall, f1, priceMatchRate };
}

export function scoreReceiptPrediction(params: {
  truth: GroundTruthReceipt;
  prediction: PredictedReceipt;
  validationWarnings: Array<{ code: string }>;
  latencyMs: number;
  escalated: boolean;
  fallbackUsed: string | null;
}): SampleEvalResult {
  const {
    truth,
    prediction,
    validationWarnings,
    latencyMs,
    escalated,
    fallbackUsed,
  } = params;

  const itemScores = scoreItems(truth.items, prediction.items);
  const hasTotalMismatch = validationWarnings.some(
    (w) => w.code === "TOTAL_MISMATCH"
  );

  return {
    id: truth.id,
    ok: true,
    latencyMs,
    escalated,
    fallbackUsed,
    merchantMatch: isMerchantMatch(truth.merchant, prediction.merchant),
    dateMatch: truth.date === prediction.date,
    totalMatch: truth.total === prediction.total,
    categoryMatch: truth.category === prediction.category,
    itemPrecision: itemScores.precision,
    itemRecall: itemScores.recall,
    itemF1: itemScores.f1,
    itemPriceMatchRate: itemScores.priceMatchRate,
    validationPassed: !hasTotalMismatch,
  };
}

function roundPct(ratio: number): number {
  return Math.round(ratio * 1000) / 10;
}

export function computePercentile(
  values: number[],
  percentile: number
): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((percentile / 100) * sorted.length) - 1;
  const index = Math.min(sorted.length - 1, Math.max(0, rank));
  return sorted[index] ?? 0;
}

export function aggregateEvalReport(params: {
  profile: string;
  model: string;
  results: SampleEvalResult[];
  estimatedCostPerReceiptUsd: number;
}): EvalProfileReport {
  const { profile, model, results, estimatedCostPerReceiptUsd } = params;
  const totalCount = results.length;
  const okResults = results.filter((r) => r.ok);
  const denom = totalCount || 1;

  const sumBy = (selector: (r: SampleEvalResult) => number) =>
    okResults.reduce((acc, item) => acc + selector(item), 0);

  const latencies = okResults.map((r) => r.latencyMs);
  const avgLatencyMs =
    latencies.length > 0
      ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
      : 0;

  return {
    profile,
    model,
    sampleCount: totalCount,
    successCount: okResults.length,
    merchantAccuracyPct: roundPct(
      sumBy((r) => (r.merchantMatch ? 1 : 0)) / denom
    ),
    dateAccuracyPct: roundPct(sumBy((r) => (r.dateMatch ? 1 : 0)) / denom),
    totalAccuracyPct: roundPct(sumBy((r) => (r.totalMatch ? 1 : 0)) / denom),
    categoryAccuracyPct: roundPct(
      sumBy((r) => (r.categoryMatch ? 1 : 0)) / denom
    ),
    itemPrecisionPct: roundPct(sumBy((r) => r.itemPrecision) / denom),
    itemRecallPct: roundPct(sumBy((r) => r.itemRecall) / denom),
    itemF1Pct: roundPct(sumBy((r) => r.itemF1) / denom),
    itemPriceMatchPct: roundPct(sumBy((r) => r.itemPriceMatchRate) / denom),
    validationPassPct: roundPct(
      sumBy((r) => (r.validationPassed ? 1 : 0)) / denom
    ),
    escalationRatePct: roundPct(sumBy((r) => (r.escalated ? 1 : 0)) / denom),
    avgLatencyMs,
    p95LatencyMs: Math.round(computePercentile(latencies, 95)),
    estimatedCostPerReceiptUsd,
  };
}

export function renderEvalMarkdownTable(reports: EvalProfileReport[]): string {
  const header = [
    "| Profil | Model | Sampel | Merchant | Tanggal | Total | Item F1 | Harga Item | Kategori | Validasi | Eskalasi | Latensi avg/p95 | Est. Biaya/struk |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
  ];

  const rows = reports.map(
    (r) =>
      `| ${r.profile} | \`${r.model}\` | ${r.successCount}/${r.sampleCount} | ${r.merchantAccuracyPct}% | ${r.dateAccuracyPct}% | ${r.totalAccuracyPct}% | ${r.itemF1Pct}% | ${r.itemPriceMatchPct}% | ${r.categoryAccuracyPct}% | ${r.validationPassPct}% | ${r.escalationRatePct}% | ${r.avgLatencyMs}/${r.p95LatencyMs} ms | $${r.estimatedCostPerReceiptUsd.toFixed(5)} |`
  );

  return [...header, ...rows].join("\n");
}
