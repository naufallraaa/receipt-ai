import Link from "next/link";
import { DashboardCharts } from "@/components/dashboard/DashboardCharts";
import { QuotaNotice } from "@/components/usage/QuotaNotice";
import { requirePageUser } from "@/lib/auth/session";
import { formatIndonesianDate } from "@/lib/parsers/date";
import { formatRupiah } from "@/lib/parsers/rupiah";
import { getDateRangePresets } from "@/lib/stats/presets";
import {
  resolveStatsDateRange,
  StatsSummaryQuerySchema,
} from "@/lib/stats/schemas";
import { getDashboardSummaryForUser } from "@/lib/stats/summary";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getDailyUsageForUser,
  type DailyUsageSummary,
} from "@/lib/usage/quota";

interface DashboardPageProps {
  searchParams: Promise<{
    from?: string;
    to?: string;
  }>;
}

function buildExportCsvHref(from: string, to: string): string {
  const params = new URLSearchParams();
  params.set("from", from);
  params.set("to", to);
  return `/api/export/csv?${params.toString()}`;
}

export default async function DashboardPage({
  searchParams,
}: DashboardPageProps) {
  const rawParams = await searchParams;
  const user = await requirePageUser();
  const supabase = await createSupabaseServerClient();

  const parsedQuery = StatsSummaryQuerySchema.safeParse({
    from: rawParams.from,
    to: rawParams.to,
  });

  const queryErrorMessage = parsedQuery.success
    ? null
    : (parsedQuery.error.issues[0]?.message ??
      "Rentang tanggal filter tidak valid.");

  const activeRange = resolveStatsDateRange(
    parsedQuery.success ? parsedQuery.data : {}
  );

  const [summary, usage] = await Promise.all([
    getDashboardSummaryForUser(supabase, user.id, activeRange),
    getDailyUsageForUser(user.id).catch((): DailyUsageSummary | null => null),
  ]);

  const periodHeading = activeRange.isDefaultRange
    ? `Bulan ini (${formatIndonesianDate(activeRange.from)} s.d. ${formatIndonesianDate(activeRange.to)})`
    : `${formatIndonesianDate(activeRange.from)} s.d. ${formatIndonesianDate(activeRange.to)}`;

  const exportCsvHref = buildExportCsvHref(activeRange.from, activeRange.to);
  const datePresets = getDateRangePresets();
  const averagePerReceipt =
    summary.receiptCount > 0
      ? Math.round(summary.periodTotal / summary.receiptCount)
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            Ringkasan Pengeluaran
          </h1>
          <p className="text-sm text-muted">{periodHeading}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {summary.hasAnyConfirmedReceipt ? (
            <a
              href={exportCsvHref}
              className="inline-flex h-11 items-center justify-center rounded-[6px] border border-control bg-surface px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
            >
              Export CSV
            </a>
          ) : null}
          <Link
            href="/scan"
            className="hidden h-11 items-center justify-center rounded-[6px] bg-money px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover md:inline-flex"
          >
            Scan Struk
          </Link>
        </div>
      </div>

      {usage ? <QuotaNotice usage={usage} /> : null}

      {!summary.hasAnyConfirmedReceipt ? (
        <section
          aria-labelledby="empty-dashboard-heading"
          className="rounded-[10px] border border-hairline bg-surface p-6"
        >
          <h2
            id="empty-dashboard-heading"
            className="text-base font-semibold text-ink"
          >
            Belum ada struk bulan ini
          </h2>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted">
            Foto struk pertama Anda untuk mulai mencatat pengeluaran. Grafik per
            kategori, tren 6 bulan terakhir, 5 toko teratas, dan daftar struk
            terbaru akan tampil di sini setelah ada struk yang dikonfirmasi.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/scan"
              className="inline-flex h-11 items-center justify-center rounded-[6px] bg-money px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
            >
              Scan Struk Pertama
            </Link>
            <Link
              href="/receipts"
              className="inline-flex h-11 items-center justify-center rounded-[6px] border border-control bg-surface px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
            >
              Lihat Riwayat
            </Link>
          </div>
        </section>
      ) : (
        <>
          <section
            aria-labelledby="period-summary-heading"
            className="overflow-hidden rounded-[10px] border border-hairline bg-surface"
          >
            <h2 id="period-summary-heading" className="sr-only">
              Ringkasan pengeluaran periode terpilih
            </h2>

            <div className="grid grid-cols-1 divide-y divide-hairline sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="p-5">
                <p className="text-[13px] font-medium text-muted">
                  Total pengeluaran
                </p>
                <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums sm:text-[26px]">
                  {formatRupiah(summary.periodTotal)}
                </p>
              </div>

              <div className="p-5">
                <p className="text-[13px] font-medium text-muted">
                  Struk terkonfirmasi
                </p>
                <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums sm:text-[26px]">
                  {summary.receiptCount}
                </p>
                <p className="mt-1 font-mono text-xs text-muted tabular-nums">
                  {summary.receiptCount > 0
                    ? `Rata-rata ${formatRupiah(averagePerReceipt)}/struk`
                    : "Tidak ada transaksi di periode ini"}
                </p>
              </div>

              <div className="p-5">
                <p className="text-[13px] font-medium text-muted">
                  Kategori terbesar
                </p>
                {summary.byCategory[0] ? (
                  <>
                    <p className="mt-1.5 truncate text-lg font-semibold text-ink">
                      {summary.byCategory[0].category}
                    </p>
                    <p className="mt-1 font-mono text-xs text-muted tabular-nums">
                      {formatRupiah(summary.byCategory[0].total)} (
                      {summary.byCategory[0].percentage}%)
                    </p>
                  </>
                ) : (
                  <p className="mt-1.5 text-sm text-muted">
                    Belum ada data di rentang ini
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-3 border-t border-hairline bg-canvas/60 px-5 py-3.5">
              <div
                aria-label="Preset rentang tanggal"
                className="flex flex-wrap items-center gap-2"
              >
                {datePresets.map((preset) => {
                  const isActive =
                    activeRange.from === preset.from &&
                    activeRange.to === preset.to;
                  const href =
                    preset.id === "this-month"
                      ? "/dashboard"
                      : `/dashboard?from=${preset.from}&to=${preset.to}`;
                  return (
                    <Link
                      key={preset.id}
                      href={href}
                      aria-current={isActive ? "page" : undefined}
                      className={
                        isActive
                          ? "inline-flex h-11 items-center rounded-[6px] border border-money bg-money-tint px-3.5 text-xs font-semibold text-[#14532D]"
                          : "inline-flex h-11 items-center rounded-[6px] border border-hairline bg-surface px-3.5 text-xs font-medium text-muted transition-colors duration-150 hover:border-control hover:text-ink"
                      }
                    >
                      {preset.label}
                    </Link>
                  );
                })}
              </div>

              <form
                method="GET"
                action="/dashboard"
                className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end"
              >
                <div className="space-y-1">
                  <label
                    htmlFor="dashboard-from"
                    className="block text-[13px] font-medium text-muted"
                  >
                    Dari tanggal
                  </label>
                  <input
                    id="dashboard-from"
                    name="from"
                    type="date"
                    defaultValue={activeRange.from}
                    className="h-11 w-full rounded-[6px] border border-control bg-surface px-3 font-mono text-base text-ink sm:text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="dashboard-to"
                    className="block text-[13px] font-medium text-muted"
                  >
                    Sampai tanggal
                  </label>
                  <input
                    id="dashboard-to"
                    name="to"
                    type="date"
                    defaultValue={activeRange.to}
                    className="h-11 w-full rounded-[6px] border border-control bg-surface px-3 font-mono text-base text-ink sm:text-sm"
                  />
                </div>

                <button
                  type="submit"
                  className="inline-flex h-11 cursor-pointer items-center justify-center rounded-[6px] bg-money px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
                >
                  Terapkan
                </button>

                {!activeRange.isDefaultRange ? (
                  <Link
                    href="/dashboard"
                    className="inline-flex h-11 items-center justify-center rounded-[6px] border border-control bg-surface px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
                  >
                    Bulan Ini
                  </Link>
                ) : null}
              </form>

              {queryErrorMessage ? (
                <p role="alert" className="mt-2.5 text-sm text-danger-text">
                  {queryErrorMessage}
                </p>
              ) : null}
            </div>
          </section>

          <DashboardCharts
            byCategory={summary.byCategory}
            monthlyTrend={summary.monthlyTrend}
            periodHeading={periodHeading}
          />

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <section
              aria-labelledby="top-merchants-heading"
              className="rounded-[10px] border border-hairline bg-surface p-5"
            >
              <div className="border-b border-hairline pb-3">
                <h2
                  id="top-merchants-heading"
                  className="text-base font-semibold text-ink"
                >
                  5 Toko Teratas
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  Berdasarkan total belanja pada periode terpilih
                </p>
              </div>

              {summary.topMerchants.length === 0 ? (
                <p className="mt-4 text-sm text-muted">
                  Belum ada data toko pada rentang tanggal ini.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-hairline">
                  {summary.topMerchants.map((merchant, idx) => (
                    <li
                      key={`${merchant.merchant}-${idx}`}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">
                          {merchant.merchant}
                        </p>
                        <p className="text-xs text-muted">
                          {merchant.count} transaksi
                        </p>
                      </div>
                      <p className="shrink-0 text-right font-mono text-sm font-medium text-ink tabular-nums">
                        {formatRupiah(merchant.total)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section
              aria-labelledby="recent-receipts-heading"
              className="rounded-[10px] border border-hairline bg-surface p-5"
            >
              <div className="flex items-center justify-between gap-2 border-b border-hairline pb-3">
                <div>
                  <h2
                    id="recent-receipts-heading"
                    className="text-base font-semibold text-ink"
                  >
                    5 Struk Terakhir
                  </h2>
                  <p className="mt-0.5 text-xs text-muted">
                    Pengeluaran terkonfirmasi terbaru
                  </p>
                </div>
                <Link
                  href="/receipts"
                  className="inline-flex h-11 items-center text-sm font-medium text-money hover:underline"
                >
                  Lihat semua
                </Link>
              </div>

              <ul className="mt-2 divide-y divide-hairline">
                {summary.recentReceipts.map((receipt) => (
                  <li key={receipt.id} className="py-1.5 first:pt-1 last:pb-0">
                    <Link
                      href={`/receipts/${receipt.id}`}
                      className="-mx-2 flex items-center justify-between gap-3 rounded-[6px] px-2 py-2 transition-colors duration-150 hover:bg-subtle"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">
                          {receipt.merchant ?? "Toko Tanpa Nama"}
                        </p>
                        <p className="text-xs text-muted">
                          {receipt.purchase_date
                            ? formatIndonesianDate(receipt.purchase_date)
                            : "Tanggal belum diisi"}{" "}
                          · {receipt.category ?? "Lainnya"}
                        </p>
                      </div>
                      <p className="shrink-0 text-right font-mono text-sm font-medium text-ink tabular-nums">
                        {receipt.total !== null
                          ? formatRupiah(receipt.total)
                          : "-"}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
