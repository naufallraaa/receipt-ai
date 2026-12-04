import Link from "next/link";
import { QuotaNotice } from "@/components/usage/QuotaNotice";
import { requirePageUser } from "@/lib/auth/session";
import {
  getDailyUsageForUser,
  type DailyUsageSummary,
} from "@/lib/usage/quota";

export default async function DashboardPage() {
  const user = await requirePageUser();

  let usage: DailyUsageSummary | null = null;
  try {
    usage = await getDailyUsageForUser(user.id);
  } catch {
    usage = null;
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
          Ringkasan Pengeluaran
        </h1>
        <p className="text-sm text-muted">
          Masuk sebagai <span className="font-mono text-ink">{user.email}</span>
        </p>
      </div>

      {usage ? <QuotaNotice usage={usage} /> : null}

      <section
        aria-labelledby="empty-dashboard-heading"
        className="rounded-[10px] border border-hairline bg-surface p-6"
      >
        <h2
          id="empty-dashboard-heading"
          className="text-base font-semibold text-ink"
        >
          Belum ada struk tersimpan
        </h2>
        <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted">
          Foto struk pertama Anda untuk mulai mencatat pengeluaran. Grafik per
          kategori, tren bulanan, dan daftar 5 transaksi terbaru akan tampil di
          sini setelah ada struk yang dikonfirmasi.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            href="/scan"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] bg-money px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
          >
            Scan Struk Pertama
          </Link>
          <Link
            href="/receipts"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
          >
            Lihat Riwayat
          </Link>
        </div>
      </section>
    </div>
  );
}
