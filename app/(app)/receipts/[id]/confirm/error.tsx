"use client";

import Link from "next/link";

interface ConfirmReceiptErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ConfirmReceiptError({
  reset,
}: ConfirmReceiptErrorProps) {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
        Konfirmasi Struk
      </h1>
      <div
        role="alert"
        className="rounded-[10px] border border-danger-text/30 bg-danger-bg p-5 text-danger-text"
      >
        <p className="text-sm font-semibold">
          Gagal memuat draf konfirmasi struk.
        </p>
        <p className="mt-1 text-sm">
          Tautan gambar sementara mungkin kedaluwarsa atau koneksi sedang
          terganggu.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] bg-money px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
          >
            Muat Ulang
          </button>
          <Link
            href="/receipts"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
          >
            Kembali ke Riwayat
          </Link>
        </div>
      </div>
    </div>
  );
}
