import Link from "next/link";
import { ReceiptUploadForm } from "@/components/receipt/ReceiptUploadForm";
import { QuotaNotice } from "@/components/usage/QuotaNotice";
import { requirePageUser } from "@/lib/auth/session";
import {
  getDailyUsageForUser,
  type DailyUsageSummary,
} from "@/lib/usage/quota";

export default async function ScanPage() {
  const user = await requirePageUser();

  let usage: DailyUsageSummary | null = null;
  try {
    usage = await getDailyUsageForUser(user.id);
  } catch {
    usage = null;
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
          Scan Struk
        </h1>
        <p className="text-sm text-muted">
          Ambil foto dari kamera atau pilih gambar struk dari galeri perangkat.
        </p>
      </div>

      {usage ? <QuotaNotice usage={usage} /> : null}

      <ReceiptUploadForm />

      <p className="text-xs leading-relaxed text-muted">
        Ingin tahu bagaimana foto struk diproses dan disimpan? Baca{" "}
        <Link href="/privacy" className="text-money hover:underline">
          Kebijakan Privasi
        </Link>
        .
      </p>
    </div>
  );
}
