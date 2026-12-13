import Link from "next/link";
import { DemoLoginButton } from "@/components/auth/DemoLoginButton";
import { DemoReceiptSandbox } from "@/components/demo/DemoReceiptSandbox";
import { hasDemoAccountConfig } from "@/lib/auth/demo";
import { getDemoReceiptSamples } from "@/lib/demo/samples";

export const dynamic = "force-dynamic";

export default function DemoPage() {
  const samples = getDemoReceiptSamples();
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
          <div className="flex items-center gap-3">
            <Link
              href="/privacy"
              className="inline-flex min-h-[44px] items-center px-2 text-sm text-muted hover:text-ink"
            >
              Privasi
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-[44px] items-center px-2 text-sm font-medium text-money hover:text-money-hover"
            >
              Masuk
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 pb-20 sm:py-10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              Coba Struk Contoh
            </h1>
            <p className="text-sm leading-relaxed text-muted">
              Uji langsung alur pembacaan struk, penandaan field ragu, dan
              validasi selisih total tanpa perlu mendaftar. Seluruh contoh
              memakai hasil pre-cached sehingga tidak mengurangi kuota harian.
            </p>
          </div>

          {demoAccountEnabled ? <DemoLoginButton /> : null}
        </div>

        <DemoReceiptSandbox samples={samples} />
      </main>
    </div>
  );
}
