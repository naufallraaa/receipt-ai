import Link from "next/link";

interface ReceiptsPageProps {
  searchParams: Promise<{ saved?: string }>;
}

export default async function ReceiptsPage({
  searchParams,
}: ReceiptsPageProps) {
  const params = await searchParams;
  const justSaved = params.saved === "1";

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
          Riwayat Struk
        </h1>
        <p className="text-sm text-muted">
          Daftar seluruh transaksi yang sudah Anda konfirmasi.
        </p>
      </div>

      {justSaved ? (
        <div
          role="status"
          className="rounded-[6px] border border-money bg-money-tint px-4 py-3 text-sm text-[#14532D]"
        >
          Pengeluaran berhasil dikonfirmasi dan disimpan. Daftar struk lengkap
          beserta filter akan aktif pada Fase 2.3.
        </div>
      ) : null}

      <section className="rounded-[10px] border border-hairline bg-surface p-6">
        <h2 className="text-base font-semibold text-ink">
          Halaman Riwayat Struk
        </h2>
        <p className="mt-1.5 text-sm text-muted">
          Pencarian nama toko, filter tanggal dan kategori, serta daftar struk
          terkonfirmasi akan hadir di Fase 2.3.
        </p>
        <div className="mt-5">
          <Link
            href="/scan"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] bg-money px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
          >
            Scan Struk
          </Link>
        </div>
      </section>
    </div>
  );
}
