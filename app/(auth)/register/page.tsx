import Link from "next/link";
import { registerAction } from "@/app/(auth)/actions";
import { AuthForm } from "@/components/auth/AuthForm";

export default function RegisterPage() {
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
            href="/login"
            className="inline-flex min-h-[44px] items-center px-2 text-sm font-medium text-money hover:text-money-hover"
          >
            Masuk
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-md px-4 py-10 pb-20 sm:py-16">
        <div className="rounded-[10px] border border-hairline bg-surface p-6">
          <div className="mb-6 space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              Buat Akun Baru
            </h1>
            <p className="text-sm text-muted">
              Mulai simpan catatan struk belanja Anda secara terstruktur.
            </p>
          </div>

          <AuthForm mode="register" action={registerAction} />

          <p className="mt-5 border-t border-hairline pt-4 text-center text-xs text-muted">
            Dengan mendaftar, Anda memahami cara penyimpanan gambar struk pada{" "}
            <Link href="/privacy" className="text-money hover:underline">
              Kebijakan Privasi
            </Link>
            .
          </p>
        </div>
      </main>
    </div>
  );
}
