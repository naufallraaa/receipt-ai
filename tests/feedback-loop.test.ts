import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FeedbackReceiptRow } from "@/lib/ai/feedback";

const mockGetAuthenticatedUser = vi.fn();
const mockHasSupabasePublicConfig = vi.fn();
const mockCreateSupabaseServerClient = vi.fn();
const mockGetFeedbackSummaryForUser = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  getAuthenticatedUser: () => mockGetAuthenticatedUser(),
}));

vi.mock("@/lib/supabase/config", () => ({
  hasSupabasePublicConfig: () => mockHasSupabasePublicConfig(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => mockCreateSupabaseServerClient(),
}));

vi.mock("@/lib/ai/feedback", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ai/feedback")>();
  return {
    ...actual,
    getFeedbackSummaryForUser: (...args: unknown[]) =>
      mockGetFeedbackSummaryForUser(...args),
  };
});

describe("computeFeedbackSummary", () => {
  it("computes accuracy metrics and collects only edited receipts as correction pairs", async () => {
    const { computeFeedbackSummary } =
      await vi.importActual<typeof import("@/lib/ai/feedback")>(
        "@/lib/ai/feedback"
      );

    const rows: FeedbackReceiptRow[] = [
      {
        id: "r1",
        merchant: "Indomaret Sudirman",
        purchase_date: "2026-12-10",
        subtotal: 20000,
        tax: 0,
        service_charge: 0,
        discount: 0,
        total: 20000,
        category: "Belanja Harian",
        ai_model: "gemini-3.5-flash-lite",
        confirmed_at: "2026-12-10T10:00:00Z",
        ai_raw_json: {
          is_receipt: true,
          merchant: "INDOMARET SUDIRMAN",
          date: "2026-12-10",
          items: [],
          subtotal: 20000,
          tax: 0,
          service_charge: 0,
          discount: 0,
          total: 20000,
          category: "Belanja Harian",
          confidence: 0.95,
          notes: null,
        },
      },
      {
        id: "r2",
        merchant: "Kedai Kopi Nusantara",
        purchase_date: "2026-12-11",
        subtotal: 50000,
        tax: 5000,
        service_charge: 0,
        discount: 0,
        total: 55000,
        category: "Makanan & Minuman",
        ai_model: "gemini-3.5-flash-lite",
        confirmed_at: "2026-12-11T10:00:00Z",
        ai_raw_json: {
          is_receipt: true,
          merchant: "Kedai Kopi",
          date: "2026-12-11",
          items: [],
          subtotal: 50000,
          tax: 5000,
          service_charge: 0,
          discount: 0,
          total: 50000,
          category: "Makanan & Minuman",
          confidence: 0.72,
          notes: null,
        },
      },
      {
        id: "r3-corrupt",
        merchant: "Ignored",
        purchase_date: "2026-12-12",
        subtotal: null,
        tax: 0,
        service_charge: 0,
        discount: 0,
        total: 10000,
        category: "Lainnya",
        ai_model: null,
        confirmed_at: "2026-12-12T10:00:00Z",
        ai_raw_json: { malformed: true },
      },
    ];

    const summary = computeFeedbackSummary(rows);
    expect(summary.evaluatedReceipts).toBe(2);
    expect(summary.correctedReceipts).toBe(1);
    expect(summary.unchangedTotalRatePct).toBe(50);
    expect(summary.avgEditsPerReceipt).toBe(1);
    expect(summary.fieldAccuracy).toEqual({
      merchantPct: 50,
      datePct: 100,
      totalPct: 50,
      categoryPct: 100,
    });
    expect(summary.correctionPairs).toHaveLength(1);
    expect(summary.correctionPairs[0]?.receipt_id).toBe("r2");
    expect(summary.correctionPairs[0]?.edited_fields).toEqual([
      "merchant",
      "total",
    ]);
  });
});

describe("GET /api/feedback/export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHasSupabasePublicConfig.mockReturnValue(true);
    mockCreateSupabaseServerClient.mockResolvedValue({});
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetAuthenticatedUser.mockResolvedValue(null);
    const { GET } = await import("@/app/api/feedback/export/route");
    const response = await GET();
    expect(response.status).toBe(401);
  });

  it("returns downloadable JSON containing metrics and correction pairs", async () => {
    mockGetAuthenticatedUser.mockResolvedValue({ id: "user-1" });
    mockGetFeedbackSummaryForUser.mockResolvedValue({
      evaluatedReceipts: 3,
      correctedReceipts: 1,
      unchangedTotalRatePct: 66.7,
      avgEditsPerReceipt: 0.7,
      fieldAccuracy: {
        merchantPct: 100,
        datePct: 100,
        totalPct: 66.7,
        categoryPct: 66.7,
      },
      correctionPairs: [
        {
          receipt_id: "r-1",
          ai_model: "gemini-3.5-flash-lite",
          confirmed_at: "2026-12-13T09:00:00Z",
          edited_fields: ["total", "category"],
          ai_prediction: {
            merchant: "Warung A",
            date: "2026-12-13",
            subtotal: 20000,
            tax: 0,
            service_charge: 0,
            discount: 0,
            total: 20000,
            category: "Lainnya",
          },
          user_corrected: {
            merchant: "Warung A",
            date: "2026-12-13",
            subtotal: 20000,
            tax: 0,
            service_charge: 0,
            discount: 0,
            total: 22000,
            category: "Makanan & Minuman",
          },
        },
      ],
    });

    const { GET } = await import("@/app/api/feedback/export/route");
    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "application/json; charset=utf-8"
    );
    expect(response.headers.get("Content-Disposition")).toMatch(
      /^attachment; filename="receiptai-feedback-pairs-\d{4}-\d{2}-\d{2}\.json"$/
    );

    const payload = JSON.parse(await response.text()) as {
      metrics: { unchanged_total_rate_pct: number };
      correction_pairs: Array<{ receipt_id: string }>;
    };
    expect(payload.metrics.unchanged_total_rate_pct).toBe(66.7);
    expect(payload.correction_pairs[0]?.receipt_id).toBe("r-1");
  });
});
