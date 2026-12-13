import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { buildReceiptsCsv, listReceiptsForExport } from "@/lib/export/csv";
import { ReceiptListQuerySchema } from "@/lib/receipts/schemas";
import { getTodayWibIso } from "@/lib/stats/schemas";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  if (!hasSupabasePublicConfig()) {
    return NextResponse.json(
      { error: "Layanan penyimpanan belum dikonfigurasi." },
      { status: 503 }
    );
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sesi tidak valid. Silakan masuk kembali." },
      { status: 401 }
    );
  }

  const sp = request.nextUrl.searchParams;
  const parsed = ReceiptListQuerySchema.safeParse({
    from: sp.get("from") ?? undefined,
    to: sp.get("to") ?? undefined,
    category: sp.get("category") ?? undefined,
    q: sp.get("q") ?? undefined,
    page: 1,
    limit: 50,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Parameter filter ekspor CSV tidak valid.",
      },
      { status: 400 }
    );
  }

  try {
    const supabase = await createSupabaseServerClient();
    const rows = await listReceiptsForExport(supabase, user.id, parsed.data);
    const csv = buildReceiptsCsv(rows);
    const filename = `receiptai-pengeluaran-${getTodayWibIso()}.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal mengekspor data CSV.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
