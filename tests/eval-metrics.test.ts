import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  aggregateEvalReport,
  computePercentile,
  GroundTruthReceiptSchema,
  isMerchantMatch,
  normalizeText,
  renderEvalMarkdownTable,
  scoreItems,
  scoreReceiptPrediction,
} from "@/eval/metrics";

describe("Evaluation scoring metrics", () => {
  it("normalizes merchant names across case, punctuation, and whitespace", () => {
    expect(normalizeText("  Indomaret - Sudirman, 42! ")).toBe(
      "indomaret sudirman 42"
    );
    expect(
      isMerchantMatch("Indomaret Sudirman 42", "INDOMARET SUDIRMAN 42")
    ).toBe(true);
    expect(isMerchantMatch(null, null)).toBe(true);
    expect(isMerchantMatch("Alfamart", null)).toBe(false);
  });

  it("computes item precision, recall, F1, and price match rate", () => {
    const expected = [
      {
        name: "Susu UHT Full Cream 1L",
        qty: 2,
        unit_price: 18500,
        subtotal: 37000,
      },
      { name: "Roti Tawar Gandum", qty: 1, unit_price: 19500, subtotal: 19500 },
    ];
    const predicted = [
      {
        name: "SUSU UHT FULL CREAM 1L",
        qty: 2,
        unit_price: 18500,
        subtotal: 37000,
      },
      { name: "Roti Tawar Gandum", qty: 1, unit_price: 19000, subtotal: 19000 },
      { name: "Item Halusinasi", qty: 1, unit_price: 5000, subtotal: 5000 },
    ];

    const scores = scoreItems(expected, predicted);
    expect(scores.recall).toBe(1);
    expect(scores.precision).toBeCloseTo(2 / 3, 5);
    expect(scores.f1).toBeCloseTo(0.8, 5);
    expect(scores.priceMatchRate).toBe(0.5);
  });

  it("aggregates profile accuracy, p95 latency, and renders a Markdown table", () => {
    const truth = GroundTruthReceiptSchema.parse({
      id: "r1",
      image_file: "r1.jpg",
      is_receipt: true,
      merchant: "Indomaret",
      date: "2026-12-02",
      items: [{ name: "Aqua 600ml", qty: 2, unit_price: 4000, subtotal: 8000 }],
      total: 8000,
      category: "Belanja Harian",
    });

    const sample1 = scoreReceiptPrediction({
      truth,
      prediction: {
        is_receipt: true,
        merchant: "INDOMARET",
        date: "2026-12-02",
        items: [
          { name: "Aqua 600ml", qty: 2, unit_price: 4000, subtotal: 8000 },
        ],
        subtotal: 8000,
        tax: 0,
        service_charge: 0,
        discount: 0,
        total: 8000,
        category: "Belanja Harian",
        confidence: 0.95,
      },
      validationWarnings: [],
      latencyMs: 1200,
      escalated: false,
      fallbackUsed: null,
    });

    const sample2 = scoreReceiptPrediction({
      truth: { ...truth, id: "r2" },
      prediction: {
        is_receipt: true,
        merchant: "Alfamart",
        date: null,
        items: [],
        subtotal: 8000,
        tax: 0,
        service_charge: 0,
        discount: 0,
        total: 9000,
        category: "Lainnya",
        confidence: 0.4,
      },
      validationWarnings: [{ code: "TOTAL_MISMATCH" }],
      latencyMs: 2800,
      escalated: true,
      fallbackUsed: null,
    });

    const report = aggregateEvalReport({
      profile: "flash-lite-escalated",
      model: "gemini-2.5-flash-lite",
      results: [sample1, sample2],
      estimatedCostPerReceiptUsd: 0.00055,
    });

    expect(report.merchantAccuracyPct).toBe(50);
    expect(report.dateAccuracyPct).toBe(50);
    expect(report.totalAccuracyPct).toBe(50);
    expect(report.validationPassPct).toBe(50);
    expect(report.escalationRatePct).toBe(50);
    expect(report.avgLatencyMs).toBe(2000);
    expect(report.p95LatencyMs).toBe(2800);
    expect(computePercentile([100, 200, 300, 400, 500], 95)).toBe(500);

    const table = renderEvalMarkdownTable([report]);
    expect(table).toContain("| flash-lite-escalated |");
    expect(table).toContain("$0.00055");
  });

  it("validates all starter ground-truth JSON files in eval/dataset/", () => {
    const datasetDir = path.resolve(process.cwd(), "eval/dataset");
    const files = readdirSync(datasetDir).filter((f) => f.endsWith(".json"));
    expect(files.length).toBeGreaterThanOrEqual(3);

    for (const file of files) {
      const raw = JSON.parse(readFileSync(path.join(datasetDir, file), "utf8"));
      const parsed = GroundTruthReceiptSchema.safeParse(raw);
      expect(parsed.success, `Failed validating ${file}`).toBe(true);
    }
  });
});
