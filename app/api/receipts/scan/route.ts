import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/session";
import {
  computeSha256Hex,
  createReceiptSignedUrl,
  uploadReceiptImage,
} from "@/lib/storage/receipts";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  MAX_UPLOAD_BYTES,
  validateUploadedImage,
} from "@/lib/upload/validation";

function isFileLike(value: FormDataEntryValue | null): value is File {
  return (
    value !== null &&
    typeof value === "object" &&
    "arrayBuffer" in value &&
    "size" in value &&
    typeof value.arrayBuffer === "function" &&
    typeof value.size === "number"
  );
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (auth.errorResponse) {
    return auth.errorResponse;
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Body request harus berupa multipart/form-data.",
        },
      },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!isFileLike(file)) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Berkas gambar struk wajib disertakan pada field 'file'.",
        },
      },
      { status: 400 }
    );
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      {
        error: {
          code: "PAYLOAD_TOO_LARGE",
          message: "Ukuran foto melebihi batas maksimal 8 MB.",
        },
      },
      { status: 413 }
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const validation = validateUploadedImage(file.size, bytes);

  if (!validation.ok) {
    return NextResponse.json(
      {
        error: {
          code: validation.code,
          message: validation.message,
        },
      },
      { status: validation.status }
    );
  }

  try {
    const supabase = await createSupabaseServerClient();
    const imageHash = computeSha256Hex(bytes);

    const { imagePath } = await uploadReceiptImage(supabase, {
      userId: auth.user.id,
      bytes,
      contentType: validation.format.mimeType,
      ext: validation.format.ext,
    });

    const signedUrl = await createReceiptSignedUrl(supabase, imagePath);

    return NextResponse.json(
      {
        status: "uploaded",
        imagePath,
        signedUrl,
        mimeType: validation.format.mimeType,
        sizeBytes: validation.sizeBytes,
        imageHash,
        message:
          "Foto struk berhasil disimpan ke penyimpanan privat. Ekstraksi AI akan aktif pada Fase 1.3.",
      },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Terjadi kesalahan saat menyimpan gambar struk.";

    return NextResponse.json(
      {
        error: {
          code: "STORAGE_ERROR",
          message,
        },
      },
      { status: 500 }
    );
  }
}
