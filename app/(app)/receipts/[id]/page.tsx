import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteReceiptButton } from "@/components/receipt/DeleteReceiptButton";
import { requirePageUser } from "@/lib/auth/session";
import { getReceiptDetailForUser } from "@/lib/db/receipts";
import { formatIndonesianDate } from "@/lib/parsers/date";
import { formatRupiah } from "@/lib/parsers/rupiah";
import { isValidUuid } from "@/lib/receipts/schemas";
import { createReceiptSignedUrl } from "@/lib/storage/receipts";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface ReceiptDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function ReceiptDetailPage({
  params,
}: ReceiptDetailPageProps) {
  const { id } = await params;
  if (!isValidUuid(id)) {
    notFound();
  }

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              {receipt.merchant ?? "Struk Tanpa Nama Toko"}
            </h1>
            <span
              className={
                receipt.status === "confirmed"
                  ? "rounded-full bg-money-tint px-3 py-0.5 text-xs font-medium text-[#14532D]"
                  : "rounded-full bg-warn-bg px-3 py-0.5 text-xs font-medium text-warn-text"
              }
            >
              {receipt.status === "confirmed" ? "Terkonfirmasi" : "Draf"}
            </span>
          </div>
          <p className="font-mono text-sm text-muted">
            {formatIndonesianDate(receipt.purchase_date)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/receipts"
            className="inline-flex h-11 items-center justify-center rounded-[6px] border border-control bg-surface px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
          >
            Kembali
          </Link>
          <Link
            href={`/receipts/${receipt.id}/split`}
            className="inline-flex h-11 items-center justify-center rounded-[6px] border border-control bg-surface px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
          >
            Split Bill
          </Link>
          <Link
            href={`/receipts/${receipt.id}/confirm`}
            className="inline-flex h-11 items-center justify-center rounded-[6px] bg-money px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
          >
            Edit Struk
          </Link>
          <DeleteReceiptButton
            receiptId={receipt.id}
            merchantName={receipt.merchant}
          />
        </div>
      </div>

      {receipt.validation_warnings.length > 0 ? (
        <div
          role="status"
          className="rounded-[6px] border border-warn-border bg-warn-bg px-4 py-3 text-sm text-warn-text"
        >
          <p className="font-semibold">Catatan Validasi</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {receipt.validation_warnings.map((warning, idx) => (
              <li key={`${warning.code}-${idx}`}>{warning.message}</li>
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
              alt={`Foto struk ${receipt.merchant ?? "belanja"}`}
              className="mx-auto max-h-[380px] w-full object-contain lg:max-h-[600px]"
            />
          </div>
        </section>

        <section className="space-y-5 rounded-[10px] border border-hairline bg-surface p-5 sm:p-6 lg:col-span-7">
          <dl className="divide-y divide-hairline text-sm">
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted">Kategori</dt>
              <dd className="font-medium text-ink">
                {receipt.category ?? "Belum dipilih"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted">Tanggal Belanja</dt>
              <dd className="font-mono text-ink">
                {formatIndonesianDate(receipt.purchase_date)}
              </dd>
            </div>
            {receipt.confirmed_at ? (
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted">Dikonfirmasi Pada</dt>
                <dd className="font-mono text-xs text-muted">
                  {formatIndonesianDate(receipt.confirmed_at.slice(0, 10))}
                </dd>
              </div>
            ) : null}
          </dl>

          <div className="space-y-2 border-t border-hairline pt-4">
            <h2 className="text-sm font-semibold text-ink">
              Rincian Item ({items.length})
            </h2>
            {items.length === 0 ? (
              <p className="rounded-[6px] border border-hairline bg-subtle px-4 py-3 text-sm text-muted">
                Tidak ada rincian item terpisah pada struk ini.
              </p>
            ) : (
              <ul className="divide-y divide-hairline rounded-[6px] border border-hairline">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start justify-between gap-4 px-4 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-ink">{item.name}</p>
                      <p className="mt-0.5 font-mono text-xs text-muted tabular-nums">
                        {item.qty} x {formatRupiah(item.unit_price)}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-sm font-medium text-ink tabular-nums">
                      {formatRupiah(item.subtotal)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <dl className="space-y-2 border-t border-hairline pt-4 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Subtotal</dt>
              <dd className="font-mono text-ink tabular-nums">
                {formatRupiah(receipt.subtotal)}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Pajak</dt>
              <dd className="font-mono text-ink tabular-nums">
                {formatRupiah(receipt.tax)}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Service Charge</dt>
              <dd className="font-mono text-ink tabular-nums">
                {formatRupiah(receipt.service_charge)}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Diskon</dt>
              <dd className="font-mono text-ink tabular-nums">
                -{formatRupiah(receipt.discount)}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-hairline pt-3 text-base font-semibold">
              <dt className="text-ink">Total Pengeluaran</dt>
              <dd className="font-mono text-ink tabular-nums">
                {formatRupiah(receipt.total)}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}
