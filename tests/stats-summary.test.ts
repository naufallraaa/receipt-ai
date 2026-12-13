import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDateRangePresets } from "@/lib/stats/presets";
import {
  resolveStatsDateRange,
  StatsSummaryQuerySchema,
} from "@/lib/stats/schemas";
import {
  buildSixMonthKeys,
  computeDashboardSummary,
  type StatsReceiptRow,
} from "@/lib/stats/summary";

const mockGetAuthenticatedUser = vi.fn();
const mockHasSupabaseConfig = vi.fn();
const mockCreateSupabaseServerClient = vi.fn();
const mockGetDashboardSummaryForUser = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  getAuthenticatedUser: () => mockGetAuthenticatedUser(),
}));

vi.mock("@/lib/supabase/config", () => ({
  hasSupabasePublicConfig: () => mockHasSupabaseConfig(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => mockCreateSupabaseServerClient(),
}));

vi.mock("@/lib/stats/summary", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/stats/summary")>();
  return {
    ...actual,
    getDashboardSummaryForUser: (...args: unknown[]) =>
      mockGetDashboardSummaryForUser(...args),
  };
});

describe("Stats date range & aggregation", () => {
  it("resolves default range to current WIB month", () => {
    const ref = new Date("2026-12-04T10:00:00+07:00");
    const resolved = resolveStatsDateRange({}, ref);
    expect(resolved).toEqual({
      from: "2026-12-01",
      to: "2026-12-04",
      isDefaultRange: true,
    });
  });

  it("computes WIB quick date presets accurately across year boundaries", () => {
    const ref = new Date("2026-01-15T10:00:00+07:00");
    const presets = getDateRangePresets(ref);
    expect(presets).toEqual([
      {
        id: "this-month",
        label: "Bulan Ini",
        from: "2026-01-01",
        to: "2026-01-15",
      },
      {
        id: "last-month",
        label: "Bulan Lalu",
        from: "2025-12-01",
        to: "2025-12-31",
      },
      {
        id: "last-30-days",
        label: "30 Hari Terakhir",
        from: "2025-12-17",
        to: "2026-01-15",
      },
      {
        id: "last-6-months",
        label: "6 Bulan",
        from: "2025-08-01",
        to: "2026-01-15",
      },
    ]);
  });

  it("rejects inverted date range where from > to", () => {
    const parsed = StatsSummaryQuerySchema.safeParse({
      from: "2026-12-10",
      to: "2026-12-01",
    });
    expect(parsed.success).toBe(false);
  });

  it("builds 6 chronological month keys crossing year boundaries", () => {
    expect(buildSixMonthKeys("2026-02-15")).toEqual([
      "2025-09",
      "2025-10",
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
  });

  it("aggregates totals, categories, 6-month trend, and top 5 merchants accurately", () => {
    const periodRows: StatsReceiptRow[] = [
      {
        id: "1",
        merchant: "Indomaret",
        purchase_date: "2026-12-01",
        total: 50000,
        category: "Belanja Harian",
        created_at: "2026-12-01T10:00:00Z",
      },
      {
        id: "2",
        merchant: "indomaret ",
        purchase_date: "2026-12-02",
        total: 30000,
        category: "Belanja Harian",
        created_at: "2026-12-02T10:00:00Z",
      },
      {
        id: "3",
        merchant: "Kopi Kenangan",
        purchase_date: "2026-12-03",
        total: 20000,
        category: "Makanan & Minuman",
        created_at: "2026-12-03T10:00:00Z",
      },
    ];

    const sixMonthRows: StatsReceiptRow[] = [
      ...periodRows,
      {
        id: "4",
        merchant: "Alfamart",
        purchase_date: "2026-10-12",
        total: 75000,
        category: "Belanja Harian",
        created_at: "2026-10-12T10:00:00Z",
      },
    ];

    const summary = computeDashboardSummary({
      range: { from: "2026-12-01", to: "2026-12-04", isDefaultRange: true },
      periodRows,
      sixMonthRows,
      recentReceipts: periodRows,
      hasAnyConfirmedReceipt: true,
    });

    expect(summary.periodTotal).toBe(100000);
    expect(summary.receiptCount).toBe(3);
    expect(summary.byCategory).toEqual([
      { category: "Belanja Harian", total: 80000, count: 2, percentage: 80 },
      { category: "Makanan & Minuman", total: 20000, count: 1, percentage: 20 },
    ]);
    expect(summary.topMerchants).toEqual([
      { merchant: "Indomaret", total: 80000, count: 2 },
      { merchant: "Kopi Kenangan", total: 20000, count: 1 },
    ]);
    expect(summary.monthlyTrend).toHaveLength(6);
    expect(summary.monthlyTrend.find((m) => m.month === "2026-10")?.total).toBe(
      75000
    );
    expect(summary.monthlyTrend.find((m) => m.month === "2026-11")?.total).toBe(
      0
    );
    expect(summary.monthlyTrend.find((m) => m.month === "2026-12")?.total).toBe(
      100000
    );
  });
});

describe("GET /api/stats/summary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHasSupabaseConfig.mockReturnValue(true);
    mockCreateSupabaseServerClient.mockResolvedValue({});
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetAuthenticatedUser.mockResolvedValue(null);
    const { GET } = await import("@/app/api/stats/summary/route");
    const response = await GET(
      new NextRequest("http://localhost:3000/api/stats/summary")
    );
    expect(response.status).toBe(401);
  });

  it("returns 400 when date range is invalid", async () => {
    mockGetAuthenticatedUser.mockResolvedValue({ id: "user-1" });
    const { GET } = await import("@/app/api/stats/summary/route");
    const response = await GET(
      new NextRequest(
        "http://localhost:3000/api/stats/summary?from=2026-12-20&to=2026-12-01"
      )
    );
    expect(response.status).toBe(400);
  });

  it("returns 200 with summary payload for authenticated user", async () => {
    mockGetAuthenticatedUser.mockResolvedValue({ id: "user-1" });
    mockGetDashboardSummaryForUser.mockResolvedValue({
      range: { from: "2026-12-01", to: "2026-12-04", isDefaultRange: false },
      hasAnyConfirmedReceipt: true,
      periodTotal: 50000,
      receiptCount: 1,
      byCategory: [
        { category: "Belanja Harian", total: 50000, count: 1, percentage: 100 },
      ],
      monthlyTrend: [],
      topMerchants: [{ merchant: "Indomaret", total: 50000, count: 1 }],
      recentReceipts: [],
    });

    const { GET } = await import("@/app/api/stats/summary/route");
    const response = await GET(
      new NextRequest(
        "http://localhost:3000/api/stats/summary?from=2026-12-01&to=2026-12-04"
      )
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.periodTotal).toBe(50000);
    expect(mockGetDashboardSummaryForUser).toHaveBeenCalledWith(
      expect.anything(),
      "user-1",
      { from: "2026-12-01", to: "2026-12-04", isDefaultRange: false }
    );
  });
});
