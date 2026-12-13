import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/session";
import {
  deleteReceiptForUser,
  findPotentialDuplicateReceipt,
  getReceiptDetailForUser,
  updateReceiptForUser,
} from "@/lib/db/receipts";
import { isValidUuid, ReceiptUpdateSchema } from "@/lib/receipts/schemas";
import { createReceiptSignedUrl } from "@/lib/storage/receipts";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface ReceiptRouteContext {
  params: Promise<{ id: string }>;
}

function notFoundResponse() {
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

export async function GET(_request: Request, context: ReceiptRouteContext) {
  const auth = await requireApiUser();
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return notFoundResponse();
  }

  try {
    const supabase = await createSupabaseServerClient();
    const detail = await getReceiptDetailForUser(supabase, auth.user.id, id);
    if (!detail) {
      return notFoundResponse();
    }

    const [signedUrl, potentialDuplicate] = await Promise.all([
      createReceiptSignedUrl(supabase, detail.receipt.image_path),
      findPotentialDuplicateReceipt(supabase, auth.user.id, {
        excludeReceiptId: detail.receipt.id,
        merchant: detail.receipt.merchant,
        purchaseDate: detail.receipt.purchase_date,
        total: detail.receipt.total,
      }).catch(() => null),
    ]);

    return NextResponse.json(
      {
        receipt: detail.receipt,
        items: detail.items,
        signedUrl,
        potentialDuplicate,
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
              : "Gagal mengambil detail struk.",
        },
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request, context: ReceiptRouteContext) {
  const auth = await requireApiUser();
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return notFoundResponse();
  }

  let body: unknown;
  try {
    body = await request.json();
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

  const parsed = ReceiptUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message:
            parsed.error.issues[0]?.message ??
            "Data pembaruan struk tidak valid.",
          details: parsed.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
      },
      { status: 400 }
    );
  }

  try {
    const supabase = await createSupabaseServerClient();
    const updated = await updateReceiptForUser(
      supabase,
      auth.user.id,
      id,
      parsed.data
    );
    if (!updated) {
      return notFoundResponse();
    }

    const potentialDuplicate = await findPotentialDuplicateReceipt(
      supabase,
      auth.user.id,
      {
        excludeReceiptId: updated.receipt.id,
        merchant: updated.receipt.merchant,
        purchaseDate: updated.receipt.purchase_date,
        total: updated.receipt.total,
      }
    ).catch(() => null);

    return NextResponse.json(
      {
        receipt: updated.receipt,
        items: updated.items,
        validationWarnings: updated.receipt.validation_warnings,
        potentialDuplicate,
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
              : "Gagal menyimpan perubahan struk.",
        },
      },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: ReceiptRouteContext) {
  const auth = await requireApiUser();
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return notFoundResponse();
  }

  try {
    const supabase = await createSupabaseServerClient();
    const deleted = await deleteReceiptForUser(supabase, auth.user.id, id);
    if (!deleted) {
      return notFoundResponse();
    }

    return NextResponse.json({ deleted: true }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message:
            err instanceof Error ? err.message : "Gagal menghapus struk.",
        },
      },
      { status: 500 }
    );
  }
}
