import Link from "next/link";
import { loginAction } from "@/app/(auth)/actions";
import { AuthForm } from "@/components/auth/AuthForm";
import { sanitizeRedirectPath } from "@/lib/auth/routes";

interface LoginPageProps {
  searchParams: Promise<{ next?: string; error?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = sanitizeRedirectPath(params.next);
  const initialError =
    params.error === "auth_callback"
      ? "Tautan verifikasi tidak valid atau sudah kedaluwarsa. Silakan masuk kembali."
      : null;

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
            href="/register"
            className="inline-flex min-h-[44px] items-center px-2 text-sm font-medium text-money hover:text-money-hover"
          >
            Buat Akun
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-md px-4 py-10 pb-20 sm:py-16">
        <div className="rounded-[10px] border border-hairline bg-surface p-6">
          <div className="mb-6 space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              Masuk ke ReceiptAI
            </h1>
            <p className="text-sm text-muted">
              Akses riwayat struk belanja dan ringkasan pengeluaran Anda.
            </p>
          </div>

          <AuthForm
            mode="login"
            action={loginAction}
            nextPath={nextPath}
            initialError={initialError}
          />
        </div>
      </main>
    </div>
  );
}
