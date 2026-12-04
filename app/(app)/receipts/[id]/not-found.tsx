import Link from "next/link";

export default function ReceiptNotFound() {
  return (
    <section className="rounded-[10px] border border-hairline bg-surface p-6">
      <h1 className="text-lg font-semibold text-ink">Struk tidak ditemukan</h1>
      <p className="mt-1.5 text-sm text-muted">
        Struk ini mungkin sudah dihapus atau tidak terdaftar pada akun Anda.
      </p>
      <div className="mt-5">
        <Link
          href="/receipts"
          className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] bg-money px-4 py-2 text-sm font-medium text-white hover:bg-money-hover"
        >
          Kembali ke Riwayat Struk
        </Link>
      </div>
    </section>
  );
}
