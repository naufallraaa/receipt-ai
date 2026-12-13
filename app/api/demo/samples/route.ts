import { NextRequest, NextResponse } from "next/server";
import {
  getDemoReceiptSampleById,
  getDemoReceiptSamples,
} from "@/lib/demo/samples";

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id")?.trim();

  if (id) {
    const sample = getDemoReceiptSampleById(id);
    if (!sample) {
      return NextResponse.json(
        { error: "Struk contoh tidak ditemukan." },
        { status: 404 }
      );
    }
    return NextResponse.json({
      cached: true,
      quotaUsed: 0,
      sample,
    });
  }

  return NextResponse.json({
    cached: true,
    quotaUsed: 0,
    samples: getDemoReceiptSamples(),
  });
}
