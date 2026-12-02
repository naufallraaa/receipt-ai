import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/session";
import { confirmReceiptForUser } from "@/lib/db/receipts";
import {
  isValidUuid,
  ReceiptUpdateSchema,
  type ReceiptUpdateInput,
} from "@/lib/receipts/schemas";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface ConfirmRouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: ConfirmRouteContext) {
  const auth = await requireApiUser();
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json(
      {
        error: {
          code: "NOT_FOUND",
          message: "Struk tidak ditemukan.",
        },
      },
      { status: 404 }
    );
  }

  let updatePayload: ReceiptUpdateInput | undefined;
  const rawBody = await request.text();
  if (rawBody.trim().length > 0) {
    let jsonBody: unknown;
    try {
      jsonBody = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Body request harus berupa JSON yang valid.",
          },
        },
        { status: 400 }
      );
    }

    const parsed = ReceiptUpdateSchema.safeParse(jsonBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message:
              parsed.error.issues[0]?.message ??
              "Data konfirmasi struk tidak valid.",
            details: parsed.error.issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          },
        },
        { status: 400 }
      );
    }
    updatePayload = parsed.data;
  }

  try {
    const supabase = await createSupabaseServerClient();
    const result = await confirmReceiptForUser(
      supabase,
      auth.user.id,
      id,
      updatePayload
    );

    if (!result.ok) {
      return NextResponse.json(
        {
          error: {
            code: result.status === 404 ? "NOT_FOUND" : "VALIDATION_ERROR",
            message: result.message,
            details: result.errors.length > 0 ? { errors: result.errors } : {},
          },
        },
        { status: result.status }
      );
    }

    return NextResponse.json(
      {
        receipt: result.detail.receipt,
        items: result.detail.items,
        validationWarnings: result.detail.receipt.validation_warnings,
      },
      { status: 200 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message:
            err instanceof Error
              ? err.message
              : "Gagal mengonfirmasi pengeluaran.",
        },
      },
      { status: 500 }
    );
  }
}
