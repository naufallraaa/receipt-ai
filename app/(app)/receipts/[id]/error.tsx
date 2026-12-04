"use client";

import Link from "next/link";

interface ReceiptDetailErrorProps {
  reset: () => void;
}

export default function ReceiptDetailError({ reset }: ReceiptDetailErrorProps) {
  return (
    <section
      role="alert"
      className="rounded-[10px] border border-danger-border bg-danger-bg p-6 text-danger-text"
    >
      <h1 className="text-lg font-semibold">Gagal memuat detail struk</h1>
      <p className="mt-1.5 text-sm">
        Terjadi gangguan saat mengambil data struk ini. Silakan coba kembali.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] bg-danger-border px-4 py-2 text-sm font-medium text-white hover:bg-danger-text"
        >
          Coba Lagi
        </button>
        <Link
          href="/receipts"
          className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-subtle"
        >
          Kembali ke Riwayat
        </Link>
      </div>
    </section>
  );
}
