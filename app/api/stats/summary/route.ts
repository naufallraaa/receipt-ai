import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth/session";
import {
  resolveStatsDateRange,
  StatsSummaryQuerySchema,
} from "@/lib/stats/schemas";
import { getDashboardSummaryForUser } from "@/lib/stats/summary";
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
  const parsed = StatsSummaryQuerySchema.safeParse({
    from: sp.get("from") ?? undefined,
    to: sp.get("to") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Parameter rentang tanggal tidak valid.",
      },
      { status: 400 }
    );
  }

  const range = resolveStatsDateRange(parsed.data);

  try {
    const supabase = await createSupabaseServerClient();
    const summary = await getDashboardSummaryForUser(supabase, user.id, range);
    return NextResponse.json(summary);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memuat ringkasan statistik.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
