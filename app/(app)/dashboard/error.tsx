"use client";

interface DashboardErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function DashboardError({ reset }: DashboardErrorProps) {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
        Ringkasan Pengeluaran
      </h1>
      <div
        role="alert"
        className="rounded-[10px] border border-danger-text/30 bg-danger-bg p-5 text-danger-text"
      >
        <p className="text-sm font-semibold">Gagal memuat data ringkasan.</p>
        <p className="mt-1 text-sm">
          Terjadi gangguan saat mengambil statistik pengeluaran Anda.
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-[6px] bg-money px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
        >
          Muat Ulang
        </button>
      </div>
    </div>
  );
}
