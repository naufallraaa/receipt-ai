import { NextResponse } from "next/server";
import { getFeedbackSummaryForUser } from "@/lib/ai/feedback";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { getTodayWibIso } from "@/lib/stats/schemas";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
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

  try {
    const supabase = await createSupabaseServerClient();
    const summary = await getFeedbackSummaryForUser(supabase, user.id);
    const filename = `receiptai-feedback-pairs-${getTodayWibIso()}.json`;

    const payload = {
      exported_at: new Date().toISOString(),
      metrics: {
        evaluated_receipts: summary.evaluatedReceipts,
        corrected_receipts: summary.correctedReceipts,
        unchanged_total_rate_pct: summary.unchangedTotalRatePct,
        avg_edits_per_receipt: summary.avgEditsPerReceipt,
        field_accuracy: summary.fieldAccuracy,
      },
      correction_pairs: summary.correctionPairs,
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Gagal mengekspor pasangan feedback AI.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
