import Link from "next/link";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 text-ink">
      <main className="w-full max-w-md rounded-[10px] border border-hairline bg-surface p-6 text-center">
        <p className="font-mono text-xs font-medium text-muted">404</p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight text-ink">
          Halaman tidak ditemukan
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Tautan yang Anda buka tidak tersedia atau struk sudah dihapus.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link
            href="/dashboard"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] bg-money px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
          >
            Ke Dashboard
          </Link>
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
