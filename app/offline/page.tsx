"use client";

import Link from "next/link";

export default function OfflinePage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 text-ink">
      <main className="w-full max-w-md rounded-[10px] border border-hairline bg-surface p-6 text-center">
        <p className="font-mono text-xs font-medium text-muted">OFFLINE</p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight text-ink">
          Tidak ada koneksi internet
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          ReceiptAI membutuhkan koneksi internet untuk memindai struk dan
          menyinkronkan catatan pengeluaran Anda. Periksa sinyal lalu coba lagi.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex h-11 cursor-pointer items-center justify-center rounded-[6px] bg-money px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
          >
            Coba Lagi
          </button>
          <Link
            href="/dashboard"
            className="inline-flex h-11 items-center justify-center rounded-[6px] border border-control bg-surface px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
          >
            Ke Dashboard
          </Link>
        </div>
      </main>
    </div>
  );
}
