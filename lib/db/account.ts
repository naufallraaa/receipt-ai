import type { SupabaseClient } from "@supabase/supabase-js";
import {
  deleteReceiptImages,
  listUserReceiptStoragePaths,
} from "@/lib/storage/receipts";

export interface DeleteAccountResult {
  removedImages: number;
}

/**
 * Permanently removes all storage images, usage counters, and the Supabase Auth user.
 * Deleting the Auth user cascades to public.users, receipts, and receipt_items.
 */
export async function deleteAccountAndData(
  adminSupabase: SupabaseClient,
  userId: string
): Promise<DeleteAccountResult> {
  const { data: receiptRows, error: selectError } = await adminSupabase
    .from("receipts")
    .select("image_path")
    .eq("user_id", userId);

  if (selectError) {
    throw new Error(
      `Gagal mengambil daftar gambar struk pengguna: ${selectError.message}`
    );
  }

  const dbImagePaths = (receiptRows ?? [])
    .map((row) =>
      typeof row.image_path === "string" ? row.image_path.trim() : ""
    )
    .filter(Boolean);

  const folderPaths = await listUserReceiptStoragePaths(adminSupabase, userId);
  const removedImages = await deleteReceiptImages(adminSupabase, [
    ...dbImagePaths,
    ...folderPaths,
  ]);

  const { error: usageError } = await adminSupabase
    .from("usage_counters")
    .delete()
    .eq("scope_key", `user:${userId}`);

  if (usageError) {
    throw new Error(
      `Gagal menghapus catatan kuota pengguna: ${usageError.message}`
    );
  }

  const { error: deleteUserError } =
    await adminSupabase.auth.admin.deleteUser(userId);

  if (deleteUserError) {
    throw new Error(`Gagal menghapus akun: ${deleteUserError.message}`);
  }

  return { removedImages };
}
