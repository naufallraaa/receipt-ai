import { NextResponse } from "next/server";
import { resolveDraftCategory } from "@/lib/ai/category-learning";
import { extractReceiptWithAi } from "@/lib/ai/client";
import type { ValidationWarning } from "@/lib/ai/schemas";
import { requireApiUser } from "@/lib/auth/session";
import {
  createReceiptDraft,
  findCachedReceiptByHash,
  findLearnedCategoryForUser,
} from "@/lib/db/receipts";
import {
  computeSha256Hex,
  createReceiptSignedUrl,
  deleteReceiptImage,
  uploadReceiptImage,
} from "@/lib/storage/receipts";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  MAX_UPLOAD_BYTES,
  validateUploadedImage,
} from "@/lib/upload/validation";
import { consumeDailyScanQuota, getScanLimits } from "@/lib/usage/quota";
import {
  dedupeValidationWarnings,
  validateReceiptBusinessRules,
} from "@/lib/validators/receipt";

export const maxDuration = 60;

const LOW_CONFIDENCE_THRESHOLD = 0.6;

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

async function safeDeleteUploadedImage(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  imagePath: string
): Promise<void> {
  try {
    await deleteReceiptImage(supabase, imagePath);
  } catch {
    // Best-effort cleanup to avoid masking the primary response error
  }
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

  const supabase = await createSupabaseServerClient();
  let uploadedImagePath: string | null = null;

  try {
    const uploadHash = computeSha256Hex(bytes);

    // 1. Reuse existing scan for the same user and identical image without burning quota
    const cachedReceipt = await findCachedReceiptByHash(
      supabase,
      auth.user.id,
      uploadHash
    );
    if (cachedReceipt) {
      const signedUrl = await createReceiptSignedUrl(
        supabase,
        cachedReceipt.image_path
      );

      return NextResponse.json(
        {
          receiptId: cachedReceipt.id,
          status: cachedReceipt.status,
          cached: true,
          fallbackMode: null,
          lowConfidence: false,
          signedUrl,
          extraction: null,
          validationWarnings: cachedReceipt.validation_warnings,
          message:
            "Foto struk yang sama sudah pernah dipindai sebelumnya. Membuka catatan terkait tanpa memakai kuota harian.",
        },
        { status: 200 }
      );
    }

    // 2. Enforce atomic per-user and global daily scan limits (WIB)
    const quota = await consumeDailyScanQuota(auth.user.id);
    if (!quota.allowed) {
      const { userDailyLimit } = getScanLimits();
      const message =
        quota.reason === "GLOBAL_LIMIT_REACHED"
          ? "Kuota scan harian sistem sedang penuh. Silakan coba lagi setelah pukul 00.00 WIB."
          : `Batas scan harian Anda (${userDailyLimit} scan per hari) sudah tercapai. Kuota diperbarui pukul 00.00 WIB.`;

      return NextResponse.json(
        {
          error: {
            code: "RATE_LIMIT_EXCEEDED",
            message,
            details: {
              reason: quota.reason,
              userRemaining: quota.userRemaining,
            },
          },
        },
        { status: 429 }
      );
    }

    // 3. Upload private image and invoke FastAPI extraction worker
    const { imagePath } = await uploadReceiptImage(supabase, {
      userId: auth.user.id,
      bytes,
      contentType: validation.format.mimeType,
      ext: validation.format.ext,
    });
    uploadedImagePath = imagePath;

    const aiResult = await extractReceiptWithAi({
      bytes,
      mimeType: validation.format.mimeType,
      filename: `receipt.${validation.format.ext}`,
    });

    if (!aiResult.ok && aiResult.code === "INVALID_IMAGE") {
      await safeDeleteUploadedImage(supabase, imagePath);
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: aiResult.message,
          },
        },
        { status: 400 }
      );
    }

    if (aiResult.ok && !aiResult.data.extraction.is_receipt) {
      await safeDeleteUploadedImage(supabase, imagePath);
      return NextResponse.json(
        {
          error: {
            code: "NOT_A_RECEIPT",
            message:
              "Gambar tidak terbaca sebagai struk belanja. Pastikan foto struk terlihat utuh dan cukup terang.",
            details: {
              notes: aiResult.data.extraction.notes,
            },
          },
        },
        { status: 422 }
      );
    }

    const learnedMatch =
      aiResult.ok && aiResult.data.extraction.merchant
        ? await findLearnedCategoryForUser(
            supabase,
            auth.user.id,
            aiResult.data.extraction.merchant
          )
        : null;

    const resolvedCategory = aiResult.ok
      ? resolveDraftCategory(aiResult.data.extraction.category, learnedMatch)
      : null;

    const businessWarnings: ValidationWarning[] = aiResult.ok
      ? validateReceiptBusinessRules({
          merchant: aiResult.data.extraction.merchant,
          purchase_date: aiResult.data.extraction.date,
          items: aiResult.data.extraction.items,
          subtotal: aiResult.data.extraction.subtotal,
          tax: aiResult.data.extraction.tax,
          service_charge: aiResult.data.extraction.service_charge,
          discount: aiResult.data.extraction.discount,
          total: aiResult.data.extraction.total,
          category: resolvedCategory?.category ?? null,
        })
      : [];

    const warnings: ValidationWarning[] = aiResult.ok
      ? [
          ...aiResult.data.validation_warnings,
          ...businessWarnings,
          ...(resolvedCategory?.warning ? [resolvedCategory.warning] : []),
        ]
      : [
          {
            code: aiResult.code,
            message: aiResult.message,
          },
        ];

    const lowConfidence =
      aiResult.ok &&
      aiResult.data.extraction.confidence < LOW_CONFIDENCE_THRESHOLD;

    if (lowConfidence) {
      warnings.push({
        code: "LOW_CONFIDENCE",
        message:
          "Tingkat keyakinan pembacaan AI rendah. Periksa kembali seluruh field sebelum menyimpan.",
      });
    }

    const dedupedWarnings = dedupeValidationWarnings(warnings);

    // Only cache uploadHash when AI extraction succeeded so failed fallback drafts never poison the hash cache
    const { receiptId } = await createReceiptDraft(supabase, {
      userId: auth.user.id,
      imagePath,
      imageHash: aiResult.ok ? uploadHash : null,
      extraction: aiResult.ok ? aiResult.data.extraction : null,
      categoryOverride:
        resolvedCategory?.applied === true ? resolvedCategory.category : null,
      aiModel: aiResult.ok ? aiResult.data.meta.ai_model : null,
      validationWarnings: dedupedWarnings,
    });

    const signedUrl = await createReceiptSignedUrl(supabase, imagePath);

    return NextResponse.json(
      {
        receiptId,
        status: "draft",
        cached: false,
        userRemaining: quota.userRemaining,
        fallbackMode: aiResult.ok ? null : "manual",
        lowConfidence,
        signedUrl,
        extraction: aiResult.ok ? aiResult.data.extraction : null,
        learnedCategory:
          resolvedCategory?.applied && resolvedCategory.learned
            ? {
                category: resolvedCategory.learned.category,
                previousAiCategory: resolvedCategory.previousAiCategory,
                source: resolvedCategory.learned.source,
                matchedReceipts: resolvedCategory.learned.matchedReceipts,
                correctedCount: resolvedCategory.learned.correctedCount,
              }
            : null,
        validationWarnings: dedupedWarnings,
        message: aiResult.ok
          ? "Hasil pembacaan struk siap diperiksa."
          : aiResult.message,
      },
      { status: 201 }
    );
  } catch (err) {
    if (uploadedImagePath) {
      await safeDeleteUploadedImage(supabase, uploadedImagePath);
    }

    const message =
      err instanceof Error
        ? err.message
        : "Terjadi kesalahan saat memproses struk belanja.";

    return NextResponse.json(
      {
        error: {
          code: "SCAN_FAILED",
          message,
        },
      },
      { status: 500 }
    );
  }
}
