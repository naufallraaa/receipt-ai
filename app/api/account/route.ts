import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isDemoUserEmail } from "@/lib/auth/demo";
import { getAuthenticatedUser } from "@/lib/auth/session";
import { deleteAccountAndData } from "@/lib/db/account";
import {
  hasSupabaseAdminConfig,
  hasSupabasePublicConfig,
} from "@/lib/supabase/config";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";

const DeleteAccountPayloadSchema = z.object({
  confirmation: z.literal("HAPUS", {
    message: 'Ketik "HAPUS" untuk mengonfirmasi penghapusan akun permanen.',
  }),
});

export async function DELETE(request: NextRequest) {
  if (!hasSupabasePublicConfig() || !hasSupabaseAdminConfig()) {
    return NextResponse.json(
      {
        error: {
          code: "CONFIG_MISSING",
          message: "Layanan penghapusan akun belum dikonfigurasi di server.",
        },
      },
      { status: 503 }
    );
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      {
        error: {
          code: "UNAUTHORIZED",
          message: "Sesi tidak valid. Silakan masuk kembali.",
        },
      },
      { status: 401 }
    );
  }

  if (isDemoUserEmail(user.email)) {
    return NextResponse.json(
      {
        error: {
          code: "DEMO_ACCOUNT_PROTECTED",
          message:
            "Akun demo bersama tidak dapat dihapus agar tetap bisa dicoba pengguna lain.",
        },
      },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = null;
  }

  const parsed = DeleteAccountPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "CONFIRMATION_REQUIRED",
          message:
            parsed.error.issues[0]?.message ??
            'Ketik "HAPUS" untuk mengonfirmasi penghapusan akun.',
        },
      },
      { status: 400 }
    );
  }

  try {
    const adminSupabase = createSupabaseAdminClient();
    const result = await deleteAccountAndData(adminSupabase, user.id);

    try {
      const serverSupabase = await createSupabaseServerClient();
      await serverSupabase.auth.signOut();
    } catch {
      // Auth user is already deleted; ignore signOut cookie cleanup errors.
    }

    return NextResponse.json({
      deleted: true,
      removedImages: result.removedImages,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menghapus akun saat ini.";
    return NextResponse.json(
      {
        error: {
          code: "DELETE_ACCOUNT_FAILED",
          message,
        },
      },
      { status: 500 }
    );
  }
}
