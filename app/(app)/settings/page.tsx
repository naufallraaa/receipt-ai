import Link from "next/link";
import { logoutAction } from "@/app/(auth)/actions";
import { InstallAppCard } from "@/components/pwa/InstallAppCard";
import { AiFeedbackCard } from "@/components/settings/AiFeedbackCard";
import { DeleteAccountSection } from "@/components/settings/DeleteAccountSection";
import { QuotaNotice } from "@/components/usage/QuotaNotice";
import {
  getFeedbackSummaryForUser,
  type FeedbackSummary,
} from "@/lib/ai/feedback";
import { isDemoUserEmail } from "@/lib/auth/demo";
import { requirePageUser } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  getDailyUsageForUser,
  type DailyUsageSummary,
} from "@/lib/usage/quota";

export default async function SettingsPage() {
  const user = await requirePageUser();
  const isDemoAccount = isDemoUserEmail(user.email);
  const supabase = await createSupabaseServerClient();

  const [usage, feedback] = await Promise.all([
    getDailyUsageForUser(user.id).catch((): DailyUsageSummary | null => null),
    getFeedbackSummaryForUser(supabase, user.id).catch(
      (): FeedbackSummary | null => null
    ),
  ]);

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
          Pengaturan
        </h1>
        <p className="text-sm text-muted">
          Informasi akun, kuota pemakaian harian, dan ringkasan privasi.
        </p>
      </div>

      {usage ? (
        <section className="rounded-[10px] border border-hairline bg-surface p-6">
          <h2 className="mb-3 text-base font-semibold text-ink">
            Kuota Scan Harian
          </h2>
          <QuotaNotice usage={usage} />
        </section>
      ) : null}

      <section className="rounded-[10px] border border-hairline bg-surface p-6">
        <h2 className="text-base font-semibold text-ink">Akun Aktif</h2>
        <dl className="mt-4 space-y-3 border-t border-hairline pt-4 text-sm">
          <div className="flex flex-col gap-1 sm:flex-row sm:justify-between">
            <dt className="text-muted">Email</dt>
            <dd className="font-mono text-ink">{user.email}</dd>
          </div>
          <div className="flex flex-col gap-1 sm:flex-row sm:justify-between">
            <dt className="text-muted">ID Pengguna</dt>
            <dd className="font-mono text-xs text-muted">{user.id}</dd>
          </div>
        </dl>

        <form
          action={logoutAction}
          className="mt-6 border-t border-hairline pt-5"
        >
          <button
            type="submit"
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
          >
            Keluar dari Akun
          </button>
        </form>
      </section>

      <section className="rounded-[10px] border border-hairline bg-surface p-6">
        <h2 className="text-base font-semibold text-ink">
          Privasi dan Penyimpanan Gambar
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Foto struk disimpan di penyimpanan privat dan hanya dapat diakses oleh
          akun Anda melalui tautan bertanda tangan berumur pendek. Pada tier
          gratis penyedia AI, data gambar yang dikirim dapat digunakan penyedia
          untuk peningkatan layanan, sehingga disarankan menutup nomor kartu
          sensitif sebelum memotret.
        </p>
        <div className="mt-4">
          <Link
            href="/privacy"
            className="inline-flex min-h-[44px] items-center text-sm font-medium text-money hover:underline"
          >
            Baca Kebijakan Privasi Lengkap
          </Link>
        </div>
      </section>

      {feedback ? <AiFeedbackCard feedback={feedback} /> : null}

      <InstallAppCard />

      <DeleteAccountSection
        userEmail={user.email ?? ""}
        isDemoAccount={isDemoAccount}
      />
    </div>
  );
}
