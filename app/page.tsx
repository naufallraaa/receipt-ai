import Link from "next/link";
import { DemoLoginButton } from "@/components/auth/DemoLoginButton";
import { hasDemoAccountConfig } from "@/lib/auth/demo";
import { getAuthenticatedUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getAuthenticatedUser();
  const demoAccountEnabled = hasDemoAccountConfig();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-hairline bg-canvas">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center text-base font-semibold tracking-tight text-ink"
          >
            ReceiptAI
          </Link>
          <Link
            href={user ? "/dashboard" : "/login"}
            className="inline-flex min-h-[44px] items-center px-2 text-sm font-medium text-money hover:text-money-hover"
          >
            {user ? "Buka Dashboard" : "Masuk"}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
        <section className="max-w-2xl space-y-5">
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Catat pengeluaran harian dari foto struk belanja.
          </h1>
          <p className="text-base leading-relaxed text-muted">
            Ambil foto struk minimarket, restoran, atau warung. Sistem
            mengekstrak nama toko, tanggal, rincian item, dan total Rupiah ke
            dalam draf yang bisa Anda periksa sebelum disimpan.
          </p>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap">
            {user ? (
              <>
                <Link
                  href="/dashboard"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] bg-money px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
                >
                  Buka Dashboard
                </Link>
                <Link
                  href="/demo"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-control bg-surface px-5 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
                >
                  Coba Struk Contoh
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/demo"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] bg-money px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
                >
                  Coba Struk Contoh
                </Link>
                <Link
                  href="/login"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-control bg-surface px-5 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
                >
                  Masuk ke Akun
                </Link>
                <Link
                  href="/register"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-control bg-surface px-5 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
                >
                  Buat Akun Baru
                </Link>
                {demoAccountEnabled ? <DemoLoginButton /> : null}
              </>
            )}
          </div>
        </section>

        <section
          aria-labelledby="alur-catatan"
          className="mt-14 border-t border-hairline pt-8"
        >
          <h2 id="alur-catatan" className="text-base font-semibold text-ink">
            Alur Pencatatan Struk
          </h2>
          <dl className="mt-5 divide-y divide-hairline rounded-[10px] border border-hairline bg-surface">
            <div className="grid gap-1 px-5 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-4">
              <dt className="font-mono text-xs font-medium text-muted sm:col-span-3">
                01. UNGGAH FOTO
              </dt>
              <dd className="text-sm text-ink sm:col-span-9">
                Ambil foto langsung dari kamera HP atau pilih gambar struk dari
                galeri (JPEG, PNG, WEBP, atau HEIC maksimal 8 MB).
              </dd>
            </div>
            <div className="grid gap-1 px-5 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-4">
              <dt className="font-mono text-xs font-medium text-muted sm:col-span-3">
                02. PERIKSA DRAF
              </dt>
              <dd className="text-sm text-ink sm:col-span-9">
                Sistem menandai field yang ragu dan memeriksa kecocokan total
                belanja dengan selisih maksimal Rp 100 sebelum disimpan.
              </dd>
            </div>
            <div className="grid gap-1 px-5 py-4 sm:grid-cols-12 sm:items-baseline sm:gap-4">
              <dt className="font-mono text-xs font-medium text-muted sm:col-span-3">
                03. REKAP & EKSPOR
              </dt>
              <dd className="text-sm text-ink sm:col-span-9">
                Pengeluaran terkonfirmasi dikelompokkan per kategori dan bulan,
                siap diekspor ke berkas CSV kapan saja.
              </dd>
            </div>
          </dl>
        </section>

        <footer className="mt-14 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-6 text-xs text-muted">
          <p>ReceiptAI · Pencatat pengeluaran dari foto struk belanja.</p>
          <div className="flex items-center gap-4">
            <Link
              href="/demo"
              className="inline-flex min-h-[44px] items-center hover:text-ink"
            >
              Struk Contoh
            </Link>
            <Link
              href="/privacy"
              className="inline-flex min-h-[44px] items-center hover:text-ink"
            >
              Kebijakan Privasi
            </Link>
          </div>
        </footer>
      </main>
    </div>
  );
}
