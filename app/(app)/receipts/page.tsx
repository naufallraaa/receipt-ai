import Link from "next/link";
import { RECEIPT_CATEGORIES } from "@/lib/ai/schemas";
import { requirePageUser } from "@/lib/auth/session";
import {
  listDraftReceiptsForUser,
  listReceiptsForUser,
} from "@/lib/db/receipts";
import { formatIndonesianDate } from "@/lib/parsers/date";
import { formatRupiah } from "@/lib/parsers/rupiah";
import {
  ReceiptListQuerySchema,
  type ReceiptListQuery,
} from "@/lib/receipts/schemas";
import { getDateRangePresets } from "@/lib/stats/presets";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface ReceiptsPageProps {
  searchParams: Promise<{
    from?: string;
    to?: string;
    category?: string;
    q?: string;
    page?: string;
    saved?: string;
    deleted?: string;
  }>;
}

function buildReceiptsHref(
  query: ReceiptListQuery,
  overrides: { page?: number; from?: string; to?: string } = {}
): string {
  const params = new URLSearchParams();
  const nextFrom = overrides.from !== undefined ? overrides.from : query.from;
  const nextTo = overrides.to !== undefined ? overrides.to : query.to;
  if (nextFrom) {
    params.set("from", nextFrom);
  }
  if (nextTo) {
    params.set("to", nextTo);
  }
  if (query.category) {
    params.set("category", query.category);
  }
  if (query.q) {
    params.set("q", query.q);
  }
  const targetPage = overrides.page ?? query.page;
  if (targetPage > 1) {
    params.set("page", String(targetPage));
  }

  const qs = params.toString();
  return qs ? `/receipts?${qs}` : "/receipts";
}

function buildExportCsvHref(query: ReceiptListQuery): string {
  const params = new URLSearchParams();
  if (query.from) {
    params.set("from", query.from);
  }
  if (query.to) {
    params.set("to", query.to);
  }
  if (query.category) {
    params.set("category", query.category);
  }
  if (query.q) {
    params.set("q", query.q);
  }
  const qs = params.toString();
  return qs ? `/api/export/csv?${qs}` : "/api/export/csv";
}

export default async function ReceiptsPage({
  searchParams,
}: ReceiptsPageProps) {
  const rawParams = await searchParams;
  const user = await requirePageUser();
  const supabase = await createSupabaseServerClient();

  const parsedQuery = ReceiptListQuerySchema.safeParse({
    from: rawParams.from,
    to: rawParams.to,
    category: rawParams.category,
    q: rawParams.q,
    page: rawParams.page,
    limit: 10,
  });

  const queryErrorMessage = parsedQuery.success
    ? null
    : (parsedQuery.error.issues[0]?.message ??
      "Filter tanggal atau kategori tidak valid.");

  const activeQuery: ReceiptListQuery = parsedQuery.success
    ? parsedQuery.data
    : { page: 1, limit: 10 };

  const hasActiveFilter = Boolean(
    activeQuery.from || activeQuery.to || activeQuery.category || activeQuery.q
  );

  const [listResult, drafts] = await Promise.all([
    listReceiptsForUser(supabase, user.id, activeQuery),
    listDraftReceiptsForUser(supabase, user.id, 5),
  ]);

  const justSaved = rawParams.saved === "1";
  const justDeleted = rawParams.deleted === "1";
  const datePresets = getDateRangePresets();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            Riwayat Struk
          </h1>
          <p className="text-sm text-muted">
            Daftar pengeluaran terkonfirmasi Anda, urut terbaru.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={buildExportCsvHref(activeQuery)}
            className="inline-flex h-11 items-center justify-center rounded-[6px] border border-control bg-surface px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
          >
            Export CSV
          </a>
          <Link
            href="/scan"
            className="hidden h-11 items-center justify-center rounded-[6px] bg-money px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover md:inline-flex"
          >
            Scan Struk
          </Link>
        </div>
      </div>

      {justSaved ? (
        <div
          role="status"
          className="rounded-[6px] border border-money bg-money-tint px-4 py-3 text-sm text-[#14532D]"
        >
          Pengeluaran berhasil dikonfirmasi dan disimpan ke riwayat.
        </div>
      ) : null}

      {justDeleted ? (
        <div
          role="status"
          className="rounded-[6px] border border-money bg-money-tint px-4 py-3 text-sm text-[#14532D]"
        >
          Struk beserta foto penyimpanannya berhasil dihapus.
        </div>
      ) : null}

      {queryErrorMessage ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-warn-border bg-warn-bg px-4 py-3 text-sm text-warn-text"
        >
          <span>{queryErrorMessage}</span>
          <Link
            href="/receipts"
            className="inline-flex min-h-[44px] items-center font-medium underline underline-offset-4"
          >
            Reset Filter
          </Link>
        </div>
      ) : null}

      {drafts.length > 0 ? (
        <section
          aria-labelledby="drafts-heading"
          className="rounded-[10px] border border-warn-border bg-warn-bg/50 p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="drafts-heading" className="text-sm font-semibold text-ink">
              Draf Menunggu Konfirmasi ({drafts.length})
            </h2>
            <span className="text-xs text-muted">
              Belum dihitung di total pengeluaran
            </span>
          </div>
          <ul className="mt-3 divide-y divide-hairline rounded-[6px] border border-hairline bg-surface">
            {drafts.map((draft) => (
              <li key={draft.id}>
                <Link
                  href={`/receipts/${draft.id}/confirm`}
                  className="flex min-h-[44px] items-center justify-between gap-4 px-4 py-3 text-sm transition-colors duration-150 hover:bg-subtle"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">
                      {draft.merchant ?? "Draf tanpa nama toko"}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {draft.purchase_date
                        ? formatIndonesianDate(draft.purchase_date)
                        : "Tanggal perlu diperiksa"}
                    </p>
                  </div>
                  <span className="shrink-0 font-medium text-money">
                    Lanjutkan
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section
        aria-label="Filter daftar struk"
        className="space-y-4 rounded-[10px] border border-hairline bg-surface p-4 sm:p-5"
      >
        <div
          aria-label="Preset rentang tanggal"
          className="flex flex-wrap items-center gap-2"
        >
          {datePresets.map((preset) => {
            const isActive =
              activeQuery.from === preset.from && activeQuery.to === preset.to;
            return (
              <Link
                key={preset.id}
                href={buildReceiptsHref(activeQuery, {
                  from: preset.from,
                  to: preset.to,
                  page: 1,
                })}
                aria-current={isActive ? "page" : undefined}
                className={
                  isActive
                    ? "inline-flex h-11 items-center rounded-[6px] border border-money bg-money-tint px-3.5 text-xs font-semibold text-[#14532D]"
                    : "inline-flex h-11 items-center rounded-[6px] border border-hairline bg-canvas px-3.5 text-xs font-medium text-muted transition-colors duration-150 hover:border-control hover:text-ink"
                }
              >
                {preset.label}
              </Link>
            );
          })}
        </div>

        <form method="GET" action="/receipts" className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <label
                htmlFor="filter-q"
                className="block text-[13px] font-medium text-muted"
              >
                Cari Nama Toko
              </label>
              <input
                id="filter-q"
                name="q"
                type="search"
                defaultValue={activeQuery.q ?? ""}
                placeholder="Contoh: Indomaret"
                className="h-11 w-full rounded-[6px] border border-control bg-surface px-3 text-base text-ink placeholder:text-muted/70 sm:text-sm"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="filter-category"
                className="block text-[13px] font-medium text-muted"
              >
                Kategori
              </label>
              <select
                id="filter-category"
                name="category"
                defaultValue={activeQuery.category ?? ""}
                className="h-11 w-full rounded-[6px] border border-control bg-surface px-3 text-base text-ink sm:text-sm"
              >
                <option value="">Semua kategori</option>
                {RECEIPT_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="filter-from"
                className="block text-[13px] font-medium text-muted"
              >
                Dari Tanggal
              </label>
              <input
                id="filter-from"
                name="from"
                type="date"
                defaultValue={activeQuery.from ?? ""}
                className="h-11 w-full rounded-[6px] border border-control bg-surface px-3 font-mono text-base text-ink sm:text-sm"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="filter-to"
                className="block text-[13px] font-medium text-muted"
              >
                Sampai Tanggal
              </label>
              <input
                id="filter-to"
                name="to"
                type="date"
                defaultValue={activeQuery.to ?? ""}
                className="h-11 w-full rounded-[6px] border border-control bg-surface px-3 font-mono text-base text-ink sm:text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className="inline-flex h-11 cursor-pointer items-center justify-center rounded-[6px] bg-money px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
            >
              Terapkan Filter
            </button>
            {hasActiveFilter ? (
              <Link
                href="/receipts"
                className="inline-flex h-11 items-center justify-center rounded-[6px] border border-control bg-surface px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
              >
                Reset Filter
              </Link>
            ) : null}
          </div>
        </form>
      </section>

      {listResult.items.length === 0 ? (
        <section className="rounded-[10px] border border-hairline bg-surface p-6">
          {listResult.pagination.totalCount > 0 ? (
            <>
              <h2 className="text-base font-semibold text-ink">
                Halaman tidak memiliki data
              </h2>
              <p className="mt-1.5 text-sm text-muted">
                Jumlah halaman tersedia lebih sedikit dari halaman yang diminta.
              </p>
              <div className="mt-5">
                <Link
                  href={buildReceiptsHref(activeQuery, { page: 1 })}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2.5 text-sm font-medium text-ink hover:bg-subtle"
                >
                  Kembali ke Halaman 1
                </Link>
              </div>
            </>
          ) : hasActiveFilter ? (
            <>
              <h2 className="text-base font-semibold text-ink">
                Tidak ada struk yang cocok
              </h2>
              <p className="mt-1.5 text-sm text-muted">
                Ubah rentang tanggal, kategori, atau kata kunci toko untuk
                melihat transaksi lainnya.
              </p>
              <div className="mt-5">
                <Link
                  href="/receipts"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2.5 text-sm font-medium text-ink hover:bg-subtle"
                >
                  Reset Filter
                </Link>
              </div>
            </>
          ) : (
            <>
              <h2 className="text-base font-semibold text-ink">
                Belum ada struk terkonfirmasi
              </h2>
              <p className="mt-1.5 text-sm text-muted">
                Foto struk belanja Anda dan konfirmasi hasilnya supaya catatan
                pengeluaran muncul di daftar ini.
              </p>
              <div className="mt-5">
                <Link
                  href="/scan"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] bg-money px-4 py-2.5 text-sm font-medium text-white hover:bg-money-hover"
                >
                  Scan Struk Pertama
                </Link>
              </div>
            </>
          )}
        </section>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span className="font-mono tabular-nums">
              Menampilkan {listResult.items.length} dari{" "}
              {listResult.pagination.totalCount} struk
            </span>
            <span className="font-mono tabular-nums">
              Halaman {listResult.pagination.page} /{" "}
              {listResult.pagination.totalPages}
            </span>
          </div>

          <ul className="divide-y divide-hairline overflow-hidden rounded-[10px] border border-hairline bg-surface">
            {listResult.items.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/receipts/${item.id}`}
                  className="flex min-h-[44px] items-center justify-between gap-4 px-4 py-3.5 transition-colors duration-150 hover:bg-subtle sm:px-5"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-ink sm:text-base">
                        {item.merchant ?? "Tanpa nama toko"}
                      </span>
                      {item.validation_warnings.length > 0 ? (
                        <span className="rounded bg-warn-bg px-2 py-0.5 text-xs font-medium text-warn-text">
                          Ada catatan
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span className="font-mono">
                        {formatIndonesianDate(item.purchase_date)}
                      </span>
                      {item.category ? (
                        <span className="rounded-full bg-subtle px-2.5 py-0.5 text-xs text-ink">
                          {item.category}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <span className="shrink-0 font-mono text-sm font-semibold text-ink tabular-nums sm:text-base">
                    {formatRupiah(item.total)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          {listResult.pagination.totalPages > 1 ? (
            <nav
              aria-label="Paginasi daftar struk"
              className="flex items-center justify-between gap-3 pt-1"
            >
              {listResult.pagination.page > 1 ? (
                <Link
                  href={buildReceiptsHref(activeQuery, {
                    page: listResult.pagination.page - 1,
                  })}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-subtle"
                >
                  Sebelumnya
                </Link>
              ) : (
                <span className="inline-flex min-h-[44px] items-center rounded-[6px] border border-hairline bg-subtle px-4 py-2 text-sm text-muted">
                  Sebelumnya
                </span>
              )}

              {listResult.pagination.page < listResult.pagination.totalPages ? (
                <Link
                  href={buildReceiptsHref(activeQuery, {
                    page: listResult.pagination.page + 1,
                  })}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-subtle"
                >
                  Berikutnya
                </Link>
              ) : (
                <span className="inline-flex min-h-[44px] items-center rounded-[6px] border border-hairline bg-subtle px-4 py-2 text-sm text-muted">
                  Berikutnya
                </span>
              )}
            </nav>
          ) : null}
        </div>
      )}
    </div>
  );
}
