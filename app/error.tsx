"use client";

import Link from "next/link";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalErrorPage({ reset }: GlobalErrorProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 text-ink">
      <main
        role="alert"
        className="w-full max-w-md rounded-[10px] border border-danger-text/30 bg-surface p-6"
      >
        <h1 className="text-lg font-semibold text-danger-text">
          Terjadi kesalahan tak terduga
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Halaman mengalami gangguan saat dimuat. Coba muat ulang atau kembali
          ke beranda.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] bg-money px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
          >
            Coba Lagi
          </button>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
          >
            Beranda
          </Link>
        </div>
      </main>
    </div>
  );
}
