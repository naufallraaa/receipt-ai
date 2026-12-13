import Link from "next/link";
import { notFound } from "next/navigation";
import { ReceiptConfirmForm } from "@/components/receipt/ReceiptConfirmForm";
import { requirePageUser } from "@/lib/auth/session";
import {
  findPotentialDuplicateReceipt,
  getReceiptDetailForUser,
} from "@/lib/db/receipts";
import { isValidUuid } from "@/lib/receipts/schemas";
import { createReceiptSignedUrl } from "@/lib/storage/receipts";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface ConfirmReceiptPageProps {
  params: Promise<{ id: string }>;
}

export default async function ConfirmReceiptPage({
  params,
}: ConfirmReceiptPageProps) {
  const { id } = await params;
  if (!isValidUuid(id)) {
    notFound();
  }

  const user = await requirePageUser();
  const supabase = await createSupabaseServerClient();

  const detail = await getReceiptDetailForUser(supabase, user.id, id);
  if (!detail) {
    notFound();
  }

  const [signedUrl, potentialDuplicate] = await Promise.all([
    createReceiptSignedUrl(supabase, detail.receipt.image_path),
    findPotentialDuplicateReceipt(supabase, user.id, {
      excludeReceiptId: detail.receipt.id,
      merchant: detail.receipt.merchant,
      purchaseDate: detail.receipt.purchase_date,
      total: detail.receipt.total,
    }).catch(() => null),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            {detail.receipt.status === "confirmed"
              ? "Edit Pengeluaran Struk"
              : "Periksa dan Konfirmasi Struk"}
          </h1>
          <p className="text-sm text-muted">
            Status saat ini:{" "}
            <span className="font-mono text-ink">
              {detail.receipt.status === "confirmed" ? "Terkonfirmasi" : "Draf"}
            </span>
          </p>
        </div>

        <Link
          href="/scan"
          className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
        >
          Scan Struk Lain
        </Link>
      </div>

      <ReceiptConfirmForm
        receipt={detail.receipt}
        initialItems={detail.items}
        signedUrl={signedUrl}
        initialPotentialDuplicate={potentialDuplicate}
      />
    </div>
  );
}
