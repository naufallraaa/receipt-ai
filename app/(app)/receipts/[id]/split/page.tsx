import Link from "next/link";
import { notFound } from "next/navigation";
import { SplitBillPanel } from "@/components/receipt/SplitBillPanel";
import { requirePageUser } from "@/lib/auth/session";
import { getReceiptDetailForUser } from "@/lib/db/receipts";
import { formatIndonesianDate } from "@/lib/parsers/date";
import { isValidUuid } from "@/lib/receipts/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface SplitBillPageProps {
  params: Promise<{ id: string }>;
}

export default async function SplitBillPage({ params }: SplitBillPageProps) {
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            Split Bill · {detail.receipt.merchant ?? "Struk Belanja"}
          </h1>
          <p className="font-mono text-sm text-muted">
            {formatIndonesianDate(detail.receipt.purchase_date)}
          </p>
        </div>

        <Link
          href={`/receipts/${detail.receipt.id}`}
          className="inline-flex h-11 items-center justify-center rounded-[6px] border border-control bg-surface px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
        >
          Kembali ke Detail
        </Link>
      </div>

      <SplitBillPanel receipt={detail.receipt} items={detail.items} />
    </div>
  );
}
