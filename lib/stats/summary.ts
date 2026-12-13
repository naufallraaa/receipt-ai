import type { SupabaseClient } from "@supabase/supabase-js";
import type { ResolvedStatsDateRange } from "@/lib/stats/schemas";

export interface StatsReceiptRow {
  id: string;
  merchant: string | null;
  purchase_date: string | null;
  total: number | null;
  category: string | null;
  created_at: string;
}

export interface CategoryStat {
  category: string;
  total: number;
  count: number;
  percentage: number;
}

export interface MonthlyTrendPoint {
  month: string;
  label: string;
  total: number;
  count: number;
}

export interface TopMerchantStat {
  merchant: string;
  total: number;
  count: number;
}

export interface DashboardSummary {
  range: ResolvedStatsDateRange;
  hasAnyConfirmedReceipt: boolean;
  periodTotal: number;
  receiptCount: number;
  byCategory: CategoryStat[];
  monthlyTrend: MonthlyTrendPoint[];
  topMerchants: TopMerchantStat[];
  recentReceipts: StatsReceiptRow[];
}

const ID_MONTH_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/**
 * Returns 6 chronological YYYY-MM keys ending on the month of anchorIsoDate.
 */
export function buildSixMonthKeys(anchorIsoDate: string): string[] {
  const year = Number.parseInt(anchorIsoDate.slice(0, 4), 10);
  const month = Number.parseInt(anchorIsoDate.slice(5, 7), 10);

  const keys: string[] = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(Date.UTC(year, month - 1 - offset, 1));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    keys.push(`${y}-${m}`);
  }
  return keys;
}

export function formatMonthKeyLabel(monthKey: string): string {
  const year = Number.parseInt(monthKey.slice(0, 4), 10);
  const month = Number.parseInt(monthKey.slice(5, 7), 10);
  if (!Number.isInteger(year) || !Number.isInteger(month)) {
    return monthKey;
  }
  return ID_MONTH_FORMATTER.format(new Date(Date.UTC(year, month - 1, 1)));
}

export function getMonthLastDayIso(monthKey: string): string {
  const year = Number.parseInt(monthKey.slice(0, 4), 10);
  const month = Number.parseInt(monthKey.slice(5, 7), 10);
  const lastDay = new Date(Date.UTC(year, month, 0));
  const y = lastDay.getUTCFullYear();
  const m = String(lastDay.getUTCMonth() + 1).padStart(2, "0");
  const d = String(lastDay.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function computeDashboardSummary(params: {
  range: ResolvedStatsDateRange;
  periodRows: StatsReceiptRow[];
  sixMonthRows: StatsReceiptRow[];
  recentReceipts: StatsReceiptRow[];
  hasAnyConfirmedReceipt: boolean;
}): DashboardSummary {
  const {
    range,
    periodRows,
    sixMonthRows,
    recentReceipts,
    hasAnyConfirmedReceipt,
  } = params;

  let periodTotal = 0;
  const categoryMap = new Map<string, { total: number; count: number }>();
  const merchantMap = new Map<
    string,
    { label: string; total: number; count: number }
  >();

  for (const row of periodRows) {
    const amount =
      typeof row.total === "number" && Number.isFinite(row.total)
        ? Math.trunc(row.total)
        : 0;
    periodTotal += amount;

    const category = row.category?.trim() || "Lainnya";
    const existingCat = categoryMap.get(category) ?? { total: 0, count: 0 };
    existingCat.total += amount;
    existingCat.count += 1;
    categoryMap.set(category, existingCat);

    const rawMerchant = row.merchant?.trim() || "Toko Tanpa Nama";
    const merchantKey = rawMerchant.toLowerCase();
    const existingMerchant = merchantMap.get(merchantKey) ?? {
      label: rawMerchant,
      total: 0,
      count: 0,
    };
    existingMerchant.total += amount;
    existingMerchant.count += 1;
    merchantMap.set(merchantKey, existingMerchant);
  }

  const byCategory: CategoryStat[] = Array.from(categoryMap.entries())
    .map(([category, stats]) => ({
      category,
      total: stats.total,
      count: stats.count,
      percentage:
        periodTotal > 0
          ? Math.round((stats.total / periodTotal) * 1000) / 10
          : 0,
    }))
    .sort(
      (a, b) => b.total - a.total || a.category.localeCompare(b.category, "id")
    );

  const topMerchants: TopMerchantStat[] = Array.from(merchantMap.values())
    .map((item) => ({
      merchant: item.label,
      total: item.total,
      count: item.count,
    }))
    .sort(
      (a, b) =>
        b.total - a.total ||
        b.count - a.count ||
        a.merchant.localeCompare(b.merchant, "id")
    )
    .slice(0, 5);

  const monthKeys = buildSixMonthKeys(range.to);
  const monthMap = new Map<string, { total: number; count: number }>();
  for (const key of monthKeys) {
    monthMap.set(key, { total: 0, count: 0 });
  }

  for (const row of sixMonthRows) {
    if (!row.purchase_date || row.purchase_date.length < 7) {
      continue;
    }
    const key = row.purchase_date.slice(0, 7);
    const bucket = monthMap.get(key);
    if (!bucket) {
      continue;
    }
    const amount =
      typeof row.total === "number" && Number.isFinite(row.total)
        ? Math.trunc(row.total)
        : 0;
    bucket.total += amount;
    bucket.count += 1;
  }

  const monthlyTrend: MonthlyTrendPoint[] = monthKeys.map((month) => {
    const bucket = monthMap.get(month) ?? { total: 0, count: 0 };
    return {
      month,
      label: formatMonthKeyLabel(month),
      total: bucket.total,
      count: bucket.count,
    };
  });

  return {
    range,
    hasAnyConfirmedReceipt,
    periodTotal,
    receiptCount: periodRows.length,
    byCategory,
    monthlyTrend,
    topMerchants,
    recentReceipts: recentReceipts.slice(0, 5),
  };
}

/**
 * Fetches confirmed receipts for the authenticated user and computes dashboard metrics.
 */
export async function getDashboardSummaryForUser(
  supabase: SupabaseClient,
  userId: string,
  range: ResolvedStatsDateRange
): Promise<DashboardSummary> {
  const monthKeys = buildSixMonthKeys(range.to);
  const firstMonthKey = monthKeys[0] ?? range.to.slice(0, 7);
  const lastMonthKey = monthKeys[monthKeys.length - 1] ?? range.to.slice(0, 7);
  const sixMonthStart = `${firstMonthKey}-01`;
  const sixMonthEnd = getMonthLastDayIso(lastMonthKey);

  const [periodResult, sixMonthResult, recentResult] = await Promise.all([
    supabase
      .from("receipts")
      .select("id, merchant, purchase_date, total, category, created_at")
      .eq("user_id", userId)
      .eq("status", "confirmed")
      .gte("purchase_date", range.from)
      .lte("purchase_date", range.to),
    supabase
      .from("receipts")
      .select("id, merchant, purchase_date, total, category, created_at")
      .eq("user_id", userId)
      .eq("status", "confirmed")
      .gte("purchase_date", sixMonthStart)
      .lte("purchase_date", sixMonthEnd),
    supabase
      .from("receipts")
      .select("id, merchant, purchase_date, total, category, created_at")
      .eq("user_id", userId)
      .eq("status", "confirmed")
      .order("purchase_date", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  if (periodResult.error) {
    throw new Error(
      `Gagal memuat ringkasan periode: ${periodResult.error.message}`
    );
  }
  if (sixMonthResult.error) {
    throw new Error(
      `Gagal memuat tren pengeluaran bulanan: ${sixMonthResult.error.message}`
    );
  }
  if (recentResult.error) {
    throw new Error(
      `Gagal memuat struk terbaru: ${recentResult.error.message}`
    );
  }

  const periodRows = (periodResult.data ?? []) as StatsReceiptRow[];
  const sixMonthRows = (sixMonthResult.data ?? []) as StatsReceiptRow[];
  const recentReceipts = (recentResult.data ?? []) as StatsReceiptRow[];

  return computeDashboardSummary({
    range,
    periodRows,
    sixMonthRows,
    recentReceipts,
    hasAnyConfirmedReceipt:
      recentReceipts.length > 0 ||
      periodRows.length > 0 ||
      sixMonthRows.length > 0,
  });
}
