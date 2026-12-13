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

/**
 * Deletes a batch of receipt storage objects in chunks of 100.
 */
export async function deleteReceiptImages(
  supabase: SupabaseClient,
  imagePaths: string[]
): Promise<number> {
  const uniquePaths = Array.from(
    new Set(imagePaths.map((p) => p.trim()).filter(Boolean))
  );
  if (uniquePaths.length === 0) {
    return 0;
  }

  const chunkSize = 100;
  for (let i = 0; i < uniquePaths.length; i += chunkSize) {
    const chunk = uniquePaths.slice(i, i + chunkSize);
    const { error } = await supabase.storage
      .from(RECEIPTS_BUCKET)
      .remove(chunk);

    if (error) {
      throw new Error(
        `Gagal menghapus gambar di penyimpanan: ${error.message}`
      );
    }
  }

  return uniquePaths.length;
}

/**
 * Lists object paths stored directly under the user's private folder in the receipts bucket.
 */
export async function listUserReceiptStoragePaths(
  supabase: SupabaseClient,
  userId: string
): Promise<string[]> {
  const paths: string[] = [];
  const pageSize = 100;
  let offset = 0;

  while (true) {
    const { data, error } = await supabase.storage
      .from(RECEIPTS_BUCKET)
      .list(userId, { limit: pageSize, offset });

    if (error) {
      throw new Error(
        `Gagal memeriksa berkas gambar pengguna: ${error.message}`
      );
    }

    if (!data || data.length === 0) {
      break;
    }

    for (const item of data) {
      if (item.name && item.name !== ".emptyFolderPlaceholder") {
        paths.push(`${userId}/${item.name}`);
      }
    }

    if (data.length < pageSize) {
      break;
    }
    offset += pageSize;
  }

  return paths;
}
