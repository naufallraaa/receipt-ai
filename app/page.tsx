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
      <header className="sticky top-0 z-20 border-b border-hairline bg-canvas/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <Link
            href="/"
            className="inline-flex h-11 items-center text-base font-semibold tracking-tight text-ink"
          >
            ReceiptAI
          </Link>
          <div className="flex items-center gap-3">
            <Link
              href="/demo"
              className="inline-flex h-11 items-center px-2 text-sm text-muted transition-colors duration-150 hover:text-ink"
            >
              Struk Contoh
            </Link>
            <Link
              href={user ? "/dashboard" : "/login"}
              className="inline-flex h-11 items-center px-2 text-sm font-medium text-money transition-colors duration-150 hover:text-money-hover"
            >
              {user ? "Buka Dashboard" : "Masuk"}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10 sm:py-14">
        <section className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center lg:gap-10">
          <div className="space-y-5 lg:col-span-7">
            <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[32px] sm:leading-[1.2]">
              Catat pengeluaran harian dari foto struk belanja.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-muted">
              Ambil foto struk minimarket, restoran, atau warung. Sistem
              mengekstrak nama toko, tanggal, rincian item, dan total Rupiah ke
              dalam draf yang bisa Anda periksa sebelum disimpan.
            </p>

            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap">
              {user ? (
                <>
                  <Link
                    href="/dashboard"
                    className="inline-flex h-11 items-center justify-center rounded-[6px] bg-money px-5 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
                  >
                    Buka Dashboard
                  </Link>
                  <Link
                    href="/demo"
                    className="inline-flex h-11 items-center justify-center rounded-[6px] border border-control bg-surface px-5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
                  >
                    Coba Struk Contoh
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    href="/demo"
                    className="inline-flex h-11 items-center justify-center rounded-[6px] bg-money px-5 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
                  >
                    Coba Struk Contoh
                  </Link>
                  <Link
                    href="/login"
                    className="inline-flex h-11 items-center justify-center rounded-[6px] border border-control bg-surface px-5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
                  >
                    Masuk ke Akun
                  </Link>
                  <Link
                    href="/register"
                    className="inline-flex h-11 items-center justify-center rounded-[6px] border border-control bg-surface px-5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
                  >
                    Buat Akun Baru
                  </Link>
                  {demoAccountEnabled ? <DemoLoginButton /> : null}
                </>
              )}
            </div>
          </div>

          <aside
            aria-label="Cuplikan hasil ekstraksi struk"
            className="rounded-[10px] border border-hairline bg-surface p-5 lg:col-span-5"
          >
            <div className="flex items-start justify-between gap-3 border-b border-hairline pb-3.5">
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted">
                  Contoh hasil ekstraksi
                </p>
                <p className="mt-0.5 truncate text-base font-semibold text-ink">
                  Indomaret Sudirman 42
                </p>
                <p className="mt-0.5 font-mono text-xs text-muted tabular-nums">
                  2 Des 2026 · Belanja Harian
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-money/30 bg-money-tint px-2.5 py-0.5 text-xs font-medium text-[#14532D]">
                Total sesuai
              </span>
            </div>

            <ul className="mt-3 divide-y divide-hairline text-sm">
              <li className="flex items-baseline justify-between gap-3 py-2">
                <span className="truncate text-ink">
                  Susu UHT Full Cream 1L{" "}
                  <span className="font-mono text-xs text-muted">×2</span>
                </span>
                <span className="shrink-0 font-mono text-ink tabular-nums">
                  Rp 37.000
                </span>
              </li>
              <li className="flex items-baseline justify-between gap-3 py-2">
                <span className="truncate text-ink">
                  Roti Tawar Gandum{" "}
                  <span className="font-mono text-xs text-muted">×1</span>
                </span>
                <span className="shrink-0 font-mono text-ink tabular-nums">
                  Rp 19.500
                </span>
              </li>
              <li className="flex items-baseline justify-between gap-3 py-2">
                <span className="truncate text-ink">
                  Air Mineral 1500ml{" "}
                  <span className="font-mono text-xs text-muted">×2</span>
                </span>
                <span className="shrink-0 font-mono text-ink tabular-nums">
                  Rp 13.000
                </span>
              </li>
              <li className="flex items-baseline justify-between gap-3 py-2 text-xs text-muted">
                <span>Diskon member</span>
                <span className="font-mono tabular-nums">-Rp 2.000</span>
              </li>
            </ul>

            <div className="mt-3 flex items-baseline justify-between border-t border-hairline pt-3">
              <span className="text-xs font-medium text-muted">
                Total akhir
              </span>
              <span className="font-mono text-lg font-semibold text-ink tabular-nums">
                Rp 67.500
              </span>
            </div>
          </aside>
        </section>

        <section
          aria-labelledby="alur-catatan"
          className="mt-14 border-t border-hairline pt-8"
        >
          <h2 id="alur-catatan" className="text-base font-semibold text-ink">
            Alur Pencatatan Struk
          </h2>
          <dl className="mt-4 divide-y divide-hairline rounded-[10px] border border-hairline bg-surface">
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

        <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-6 text-xs text-muted">
          <p>ReceiptAI · Pencatat pengeluaran dari foto struk belanja.</p>
          <div className="flex items-center gap-4">
            <Link
              href="/demo"
              className="inline-flex h-11 items-center hover:text-ink"
            >
              Struk Contoh
            </Link>
            <Link
              href="/privacy"
              className="inline-flex h-11 items-center hover:text-ink"
            >
              Kebijakan Privasi
            </Link>
          </div>
        </footer>
      </main>
    </div>
  );
}
