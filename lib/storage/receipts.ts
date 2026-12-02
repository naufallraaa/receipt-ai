import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AllowedImageExt,
  AllowedImageMimeType,
} from "@/lib/upload/validation";

export const RECEIPTS_BUCKET = "receipts";
export const DEFAULT_SIGNED_URL_TTL_SECONDS = 900;

export function computeSha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Generates a random non-guessable path scoped inside the owner's folder. */
export function buildReceiptStoragePath(
  userId: string,
  ext: AllowedImageExt
): string {
  return `${userId}/${randomUUID()}.${ext}`;
}

export async function uploadReceiptImage(
  supabase: SupabaseClient,
  params: {
    userId: string;
    bytes: Uint8Array;
    contentType: AllowedImageMimeType;
    ext: AllowedImageExt;
  }
): Promise<{ imagePath: string }> {
  const imagePath = buildReceiptStoragePath(params.userId, params.ext);

  const { error } = await supabase.storage
    .from(RECEIPTS_BUCKET)
    .upload(imagePath, params.bytes, {
      contentType: params.contentType,
      upsert: false,
    });

  if (error) {
    throw new Error(`Gagal menyimpan gambar ke penyimpanan: ${error.message}`);
  }

  return { imagePath };
}

export async function createReceiptSignedUrl(
  supabase: SupabaseClient,
  imagePath: string,
  expiresInSeconds = DEFAULT_SIGNED_URL_TTL_SECONDS
): Promise<string> {
  const { data, error } = await supabase.storage
    .from(RECEIPTS_BUCKET)
    .createSignedUrl(imagePath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new Error(
      `Gagal membuat tautan gambar sementara: ${error?.message ?? "URL kosong"}`
    );
  }

  return data.signedUrl;
}

export async function deleteReceiptImage(
  supabase: SupabaseClient,
  imagePath: string
): Promise<void> {
  const { error } = await supabase.storage
    .from(RECEIPTS_BUCKET)
    .remove([imagePath]);

  if (error) {
    throw new Error(`Gagal menghapus gambar struk: ${error.message}`);
  }
}
