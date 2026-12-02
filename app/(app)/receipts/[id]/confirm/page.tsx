import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageUser } from "@/lib/auth/session";
import { getReceiptDetailForUser } from "@/lib/db/receipts";
import { formatIndonesianDate } from "@/lib/parsers/date";
import { formatRupiah } from "@/lib/parsers/rupiah";
import { createReceiptSignedUrl } from "@/lib/storage/receipts";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface ConfirmReceiptPageProps {
  params: Promise<{ id: string }>;
}

function formatAmountOrCheck(amount: number | null): string {
  if (amount === null) {
    return "Perlu diperiksa";
  }
  return formatRupiah(amount);
}

export default async function ConfirmReceiptPage({
  params,
}: ConfirmReceiptPageProps) {
  const { id } = await params;
  const user = await requirePageUser();
  const supabase = await createSupabaseServerClient();

  const detail = await getReceiptDetailForUser(supabase, user.id, id);
  if (!detail) {
    notFound();
  }

  const signedUrl = await createReceiptSignedUrl(
    supabase,
    detail.receipt.image_path
  );
  const { receipt, items } = detail;
  const itemWarningsByIndex = new Map<number, string[]>();
  for (const warning of receipt.validation_warnings) {
    if (typeof warning.item_index === "number") {
      const existing = itemWarningsByIndex.get(warning.item_index) ?? [];
      existing.push(warning.message);
      itemWarningsByIndex.set(warning.item_index, existing);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            Periksa Draf Struk
          </h1>
          <p className="text-sm text-muted">
            Status:{" "}
            <span className="font-mono text-ink">
              {receipt.status === "confirmed" ? "Terkonfirmasi" : "Draf"}
            </span>
          </p>
        </div>

        <Link
          href="/scan"
          className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
        >
          Scan Struk Lain
        </Link>
      </div>

      {receipt.validation_warnings.length > 0 ? (
        <div
          role="alert"
          className="rounded-[6px] border border-warn-border bg-warn-bg px-4 py-3 text-sm text-warn-text"
        >
          <p className="font-semibold">Perlu perhatian sebelum disimpan</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {receipt.validation_warnings.map((warning, index) => (
              <li key={`${warning.code}-${index}`}>{warning.message}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <section className="rounded-[10px] border border-hairline bg-surface p-4 lg:sticky lg:top-6 lg:col-span-5">
          <h2 className="mb-3 text-sm font-semibold text-ink">Foto Struk</h2>
          <div className="overflow-hidden rounded-[6px] border border-hairline bg-subtle">
            {/* eslint-disable-next-line @next/next/no-img-element -- Short-lived Supabase signed URL */}
            <img
              src={signedUrl}
              alt="Foto struk yang sedang diperiksa"
              className="mx-auto max-h-[360px] w-full object-contain lg:max-h-[600px]"
            />
          </div>
        </section>

        <section className="space-y-5 rounded-[10px] border border-hairline bg-surface p-5 sm:p-6 lg:col-span-7">
          <div className="border-b border-hairline pb-4">
            <h2 className="text-base font-semibold text-ink">
              Ringkasan Hasil Ekstraksi
            </h2>
            <p className="mt-1 text-xs text-muted">
              Form pengeditan item, validasi total otomatis, dan tombol simpan
              konfirmasi akan aktif pada Fase 2.1 dan Fase 2.2.
            </p>
          </div>

          <dl className="divide-y divide-hairline text-sm">
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted">Toko / Merchant</dt>
              <dd
                className={
                  receipt.merchant
                    ? "font-medium text-ink"
                    : "rounded bg-warn-bg px-2 py-0.5 text-xs font-medium text-warn-text"
                }
              >
                {receipt.merchant ?? "Perlu diperiksa"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted">Tanggal Belanja</dt>
              <dd
                className={
                  receipt.purchase_date
                    ? "font-mono text-ink"
                    : "rounded bg-warn-bg px-2 py-0.5 text-xs font-medium text-warn-text"
                }
              >
                {receipt.purchase_date
                  ? formatIndonesianDate(receipt.purchase_date)
                  : "Perlu diperiksa"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted">Kategori</dt>
              <dd
                className={
                  receipt.category
                    ? "text-ink"
                    : "rounded bg-warn-bg px-2 py-0.5 text-xs font-medium text-warn-text"
                }
              >
                {receipt.category ?? "Perlu diperiksa"}
              </dd>
            </div>
          </dl>

          <div className="space-y-2 border-t border-hairline pt-4">
            <h3 className="text-sm font-semibold text-ink">
              Daftar Item ({items.length})
            </h3>
            {items.length === 0 ? (
              <p className="rounded-[6px] border border-hairline bg-subtle px-4 py-3 text-sm text-muted">
                Belum ada item terekstrak.
              </p>
            ) : (
              <ul className="divide-y divide-hairline rounded-[6px] border border-hairline">
                {items.map((item, index) => {
                  const rowWarnings = itemWarningsByIndex.get(index) ?? [];
                  return (
                    <li
                      key={item.id}
                      className={
                        rowWarnings.length > 0
                          ? "bg-warn-bg/60 px-4 py-3 text-sm"
                          : "px-4 py-3 text-sm"
                      }
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="font-medium text-ink">{item.name}</p>
                          <p className="mt-0.5 font-mono text-xs text-muted tabular-nums">
                            {item.qty} x {formatAmountOrCheck(item.unit_price)}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-sm font-medium text-ink tabular-nums">
                          {formatAmountOrCheck(item.subtotal)}
                        </span>
                      </div>
                      {rowWarnings.length > 0 ? (
                        <p className="mt-1.5 text-xs font-medium text-warn-text">
                          {rowWarnings[0]}
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <dl className="space-y-2 border-t border-hairline pt-4 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Subtotal</dt>
              <dd className="font-mono text-ink tabular-nums">
                {formatAmountOrCheck(receipt.subtotal)}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Pajak</dt>
              <dd className="font-mono text-ink tabular-nums">
                {formatAmountOrCheck(receipt.tax)}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Service Charge</dt>
              <dd className="font-mono text-ink tabular-nums">
                {formatAmountOrCheck(receipt.service_charge)}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Diskon</dt>
              <dd className="font-mono text-ink tabular-nums">
                -{formatAmountOrCheck(receipt.discount)}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-hairline pt-3 text-base font-semibold">
              <dt className="text-ink">Total</dt>
              <dd className="font-mono text-ink tabular-nums">
                {formatAmountOrCheck(receipt.total)}
              </dd>
            </div>
          </dl>

          <div className="border-t border-hairline pt-4">
            <Link
              href="/dashboard"
              className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
            >
              Kembali ke Ringkasan
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
