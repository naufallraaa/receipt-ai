import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/session";
import { getDailyUsageForUser } from "@/lib/usage/quota";

export async function GET() {
  const auth = await requireApiUser();
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  try {
    const usage = await getDailyUsageForUser(auth.user.id);
    return NextResponse.json(usage, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message:
            err instanceof Error
              ? err.message
              : "Gagal membaca sisa kuota scan harian.",
        },
      },
      { status: 500 }
    );
  }
}
