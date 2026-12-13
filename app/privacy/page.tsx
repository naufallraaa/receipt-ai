import Link from "next/link";
import { getAuthenticatedUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function PrivacyPage() {
  const user = await getAuthenticatedUser();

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
          <div className="flex items-center gap-3">
            <Link
              href="/demo"
              className="inline-flex min-h-[44px] items-center px-2 text-sm text-muted hover:text-ink"
            >
              Struk Contoh
            </Link>
            <Link
              href={user ? "/dashboard" : "/login"}
              className="inline-flex min-h-[44px] items-center px-2 text-sm font-medium text-money hover:text-money-hover"
            >
              {user ? "Dashboard" : "Masuk"}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-10 pb-20 sm:py-12">
        <div className="space-y-1.5">
          <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            Kebijakan Privasi Singkat
          </h1>
          <p className="text-sm text-muted">
            Ringkasan transparan mengenai bagaimana ReceiptAI memproses,
            menyimpan, dan menghapus data struk belanja Anda.
          </p>
        </div>

        <article className="space-y-6 rounded-[10px] border border-hairline bg-surface p-6 text-sm leading-relaxed text-ink">
          <section className="space-y-2">
            <h2 className="text-base font-semibold text-ink">
              1. Data yang Kami Simpan
            </h2>
            <p className="text-muted">
              ReceiptAI hanya menyimpan data yang diperlukan agar pencatatan
              pengeluaran berjalan: alamat email akun, foto struk yang Anda
              unggah, hasil ekstraksi awal AI, data pengeluaran setelah Anda
              koreksi, serta penghitung kuota scan harian.
            </p>
          </section>

          <section className="space-y-2 border-t border-hairline pt-5">
            <h2 className="text-base font-semibold text-ink">
              2. Penyimpanan Gambar & Akses Data
            </h2>
            <p className="text-muted">
              Foto struk disimpan di penyimpanan privat dengan nama berkas acak
              (UUID) di dalam folder akun Anda dan diakses memakai tautan
              bertanda tangan berumur pendek (15 menit). Setiap baris data di
              basis data dibatasi oleh kebijakan kepemilikan (Row-Level
              Security) sehingga hanya akun pemilik yang dapat melihat atau
              mengubahnya.
            </p>
          </section>

          <section className="space-y-2 border-t border-hairline pt-5">
            <h2 className="text-base font-semibold text-ink">
              3. Pemrosesan AI & Tier Gratis
            </h2>
            <p className="text-muted">
              Saat Anda memproses foto struk, gambar dikirim dari server ke
              layanan model vision AI (Gemini) untuk mengekstrak nama toko,
              tanggal, daftar item, dan total belanja. Pada layanan tier gratis
              penyedia AI, data yang dikirim dapat digunakan oleh penyedia
              tersebut untuk peningkatan layanan mereka. Oleh karena itu,
              disarankan menutup atau memotong informasi sensitif seperti nomor
              kartu pembayaran atau nama pribadi sebelum memotret struk.
            </p>
          </section>

          <section className="space-y-2 border-t border-hairline pt-5">
            <h2 className="text-base font-semibold text-ink">
              4. Pencatatan Log Server
            </h2>
            <p className="text-muted">
              Log server hanya mencatat metadata operasional seperti ID
              permintaan, status respons, kode error, dan waktu pemrosesan. Isi
              gambar struk, nomor kartu, maupun rincian teks mentah tidak
              ditulis ke log.
            </p>
          </section>

          <section className="space-y-2 border-t border-hairline pt-5">
            <h2 className="text-base font-semibold text-ink">
              5. Penghapusan Struk & Akun
            </h2>
            <p className="text-muted">
              Anda dapat menghapus satu struk kapan saja dari halaman detail
              struk (termasuk gambar aslinya di penyimpanan), atau menghapus
              seluruh akun beserta semua data dan foto struk secara permanen
              melalui menu{" "}
              <Link
                href={user ? "/settings" : "/login"}
                className="font-medium text-money hover:underline"
              >
                Pengaturan
              </Link>
              .
            </p>
          </section>
        </article>
      </main>
    </div>
  );
}
