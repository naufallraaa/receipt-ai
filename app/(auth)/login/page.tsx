import Link from "next/link";
import { loginAction } from "@/app/(auth)/actions";
import { AuthForm } from "@/components/auth/AuthForm";
import { DemoLoginButton } from "@/components/auth/DemoLoginButton";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { hasDemoAccountConfig } from "@/lib/auth/demo";
import { sanitizeRedirectPath } from "@/lib/auth/routes";

interface LoginPageProps {
  searchParams: Promise<{ next?: string; error?: string; deleted?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = sanitizeRedirectPath(params.next);
  const demoAccountEnabled = hasDemoAccountConfig();
  const accountDeleted = params.deleted === "1";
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

          {accountDeleted ? (
            <div
              role="status"
              className="mb-4 rounded-[6px] border border-money bg-money-tint px-4 py-3 text-sm text-[#14532D]"
            >
              Akun beserta seluruh data dan gambar struk Anda telah dihapus
              secara permanen.
            </div>
          ) : null}

          <div className="mb-5">
            <GoogleAuthButton nextPath={nextPath} />
            <div className="my-5 flex items-center gap-3 text-xs text-muted">
              <span className="h-px flex-1 bg-hairline" />
              <span>atau masuk dengan email</span>
              <span className="h-px flex-1 bg-hairline" />
            </div>
          </div>

          <AuthForm
            mode="login"
            action={loginAction}
            nextPath={nextPath}
            initialError={initialError}
          />

          <div className="mt-6 space-y-2.5 border-t border-hairline pt-5">
            {demoAccountEnabled ? <DemoLoginButton variant="full" /> : null}
            <Link
              href="/demo"
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
            >
              Coba Struk Contoh Tanpa Daftar
            </Link>
            <p className="pt-1 text-center text-xs text-muted">
              Baca ringkasan penyimpanan data di{" "}
              <Link href="/privacy" className="text-money hover:underline">
                Kebijakan Privasi
              </Link>
              .
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
