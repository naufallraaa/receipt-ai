import type { SupabaseClient } from "@supabase/supabase-js";
import {
  inferLearnedCategory,
  normalizeMerchantKey,
  type HistoricalCategorySample,
  type LearnedCategoryResult,
} from "@/lib/ai/category-learning";
import type {
  ReceiptCategory,
  ReceiptExtraction,
  ValidationWarning,
} from "@/lib/ai/schemas";
import {
  escapeIlikePattern,
  getConfirmBlockingErrors,
  type ReceiptListQuery,
  type ReceiptUpdateInput,
} from "@/lib/receipts/schemas";
import { deleteReceiptImage } from "@/lib/storage/receipts";
import { validateReceiptBusinessRules } from "@/lib/validators/receipt";

export interface ReceiptItemRow {
  id: string;
  receipt_id: string;
  name: string;
  qty: number;
  unit_price: number | null;
  subtotal: number | null;
  position: number;
}

export interface ReceiptRow {
  id: string;
  user_id: string;
  merchant: string | null;
  purchase_date: string | null;
  subtotal: number | null;
  tax: number;
  service_charge: number;
  discount: number;
  total: number | null;
  category: ReceiptCategory | null;
  image_path: string;
  image_hash: string | null;
  status: "draft" | "confirmed";
  ai_model: string | null;
  ai_confidence: number | null;
  ai_raw_json: unknown;
  validation_warnings: ValidationWarning[];
  created_at: string;
  confirmed_at: string | null;
}

export interface ReceiptWithItems {
  receipt: ReceiptRow;
  items: ReceiptItemRow[];
}

export type ConfirmReceiptResult =
  | { ok: true; detail: ReceiptWithItems }
  | { ok: false; status: 404 | 422; message: string; errors: string[] };

export async function createReceiptDraft(
  supabase: SupabaseClient,
  params: {
    userId: string;
    imagePath: string;
    imageHash: string | null;
    extraction: ReceiptExtraction | null;
    categoryOverride?: ReceiptCategory | null;
    aiModel: string | null;
    validationWarnings: ValidationWarning[];
  }
): Promise<{ receiptId: string }> {
  const { extraction } = params;

  const { data: insertedReceipt, error: receiptError } = await supabase
    .from("receipts")
    .insert({
      user_id: params.userId,
      merchant: extraction?.merchant ?? null,
      purchase_date: extraction?.date ?? null,
      subtotal: extraction?.subtotal ?? null,
      tax: extraction?.tax ?? 0,
      service_charge: extraction?.service_charge ?? 0,
      discount: extraction?.discount ?? 0,
      total: extraction?.total ?? null,
      category: params.categoryOverride ?? extraction?.category ?? null,
      image_path: params.imagePath,
      image_hash: params.imageHash,
      status: "draft",
      ai_model: params.aiModel,
      ai_confidence: extraction?.confidence ?? null,
      ai_raw_json: extraction ?? null,
      validation_warnings: params.validationWarnings,
    })
    .select("id")
    .single();

  if (receiptError || !insertedReceipt?.id) {
    throw new Error(
      `Gagal menyimpan draf struk ke database: ${receiptError?.message ?? "ID kosong"}`
    );
  }

  const receiptId = String(insertedReceipt.id);

  if (extraction && extraction.items.length > 0) {
    const itemRows = extraction.items.map((item, index) => ({
      receipt_id: receiptId,
      name: item.name,
      qty: item.qty,
      unit_price: item.unit_price,
      subtotal: item.subtotal,
      position: index,
    }));

    const { error: itemsError } = await supabase
      .from("receipt_items")
      .insert(itemRows);

    if (itemsError) {
      await supabase
        .from("receipts")
        .delete()
        .eq("id", receiptId)
        .eq("user_id", params.userId);
      throw new Error(
        `Gagal menyimpan daftar item struk: ${itemsError.message}`
      );
    }
  }

  return { receiptId };
}

export async function getReceiptDetailForUser(
  supabase: SupabaseClient,
  userId: string,
  receiptId: string
): Promise<ReceiptWithItems | null> {
  const { data: receipt, error: receiptError } = await supabase
    .from("receipts")
    .select("*")
    .eq("id", receiptId)
    .eq("user_id", userId)
    .maybeSingle();

  if (receiptError) {
    throw new Error(`Gagal membaca detail struk: ${receiptError.message}`);
  }

  if (!receipt) {
    return null;
  }

  const { data: items, error: itemsError } = await supabase
    .from("receipt_items")
    .select("*")
    .eq("receipt_id", receiptId)
    .order("position", { ascending: true });

  if (itemsError) {
    throw new Error(`Gagal membaca rincian item struk: ${itemsError.message}`);
  }

  return {
    receipt: receipt as ReceiptRow,
    items: (items ?? []) as ReceiptItemRow[],
  };
}

/**
 * Updates receipt header and item rows while keeping ai_raw_json untouched (FR-23).
 */
export async function updateReceiptForUser(
  supabase: SupabaseClient,
  userId: string,
  receiptId: string,
  input: ReceiptUpdateInput
): Promise<ReceiptWithItems | null> {
  const existing = await getReceiptDetailForUser(supabase, userId, receiptId);
  if (!existing) {
    return null;
  }

  const nextWarnings = validateReceiptBusinessRules({
    merchant: input.merchant,
    purchase_date: input.purchase_date,
    items: input.items,
    subtotal: input.subtotal,
    tax: input.tax,
    service_charge: input.service_charge,
    discount: input.discount,
    total: input.total,
    category: input.category,
  });

  const { error: updateError } = await supabase
    .from("receipts")
    .update({
      merchant: input.merchant,
      purchase_date: input.purchase_date,
      subtotal: input.subtotal,
      tax: input.tax,
      service_charge: input.service_charge,
      discount: input.discount,
      total: input.total,
      category: input.category,
      validation_warnings: nextWarnings,
    })
    .eq("id", receiptId)
    .eq("user_id", userId);

  if (updateError) {
    throw new Error(`Gagal memperbarui struk: ${updateError.message}`);
  }

  const { error: deleteItemsError } = await supabase
    .from("receipt_items")
    .delete()
    .eq("receipt_id", receiptId);

  if (deleteItemsError) {
    throw new Error(
      `Gagal memperbarui daftar item struk: ${deleteItemsError.message}`
    );
  }

  if (input.items.length > 0) {
    const newRows = input.items.map((item, index) => ({
      receipt_id: receiptId,
      name: item.name,
      qty: item.qty,
      unit_price: item.unit_price,
      subtotal: item.subtotal,
      position: index,
    }));

    const { error: insertItemsError } = await supabase
      .from("receipt_items")
      .insert(newRows);

    if (insertItemsError) {
      // Best-effort restore of previous items to avoid leaving empty item list
      if (existing.items.length > 0) {
        await supabase.from("receipt_items").insert(
          existing.items.map((item) => ({
            receipt_id: receiptId,
            name: item.name,
            qty: item.qty,
            unit_price: item.unit_price,
            subtotal: item.subtotal,
            position: item.position,
          }))
        );
      }
      throw new Error(
        `Gagal menyimpan daftar item baru: ${insertItemsError.message}`
      );
    }
  }

  return getReceiptDetailForUser(supabase, userId, receiptId);
}

/**
 * Validates required fields and promotes a receipt to status='confirmed' (FR-23).
 */
export async function confirmReceiptForUser(
  supabase: SupabaseClient,
  userId: string,
  receiptId: string,
  input?: ReceiptUpdateInput
): Promise<ConfirmReceiptResult> {
  const current = input
    ? await updateReceiptForUser(supabase, userId, receiptId, input)
    : await getReceiptDetailForUser(supabase, userId, receiptId);

  if (!current) {
    return {
      ok: false,
      status: 404,
      message: "Struk tidak ditemukan.",
      errors: [],
    };
  }

  const computedWarnings = validateReceiptBusinessRules({
    merchant: current.receipt.merchant,
    purchase_date: current.receipt.purchase_date,
    items: current.items,
    subtotal: current.receipt.subtotal,
    tax: current.receipt.tax,
    service_charge: current.receipt.service_charge,
    discount: current.receipt.discount,
    total: current.receipt.total,
    category: current.receipt.category,
  });

  const blockingErrors = getConfirmBlockingErrors(
    current.receipt,
    computedWarnings
  );

  if (blockingErrors.length > 0) {
    return {
      ok: false,
      status: 422,
      message:
        blockingErrors[0] ?? "Lengkapi data struk yang wajib diisi dahulu.",
      errors: blockingErrors,
    };
  }

  const confirmedAt = current.receipt.confirmed_at ?? new Date().toISOString();

  const { error: confirmError } = await supabase
    .from("receipts")
    .update({
      status: "confirmed",
      confirmed_at: confirmedAt,
      validation_warnings: computedWarnings,
    })
    .eq("id", receiptId)
    .eq("user_id", userId);

  if (confirmError) {
    throw new Error(`Gagal mengonfirmasi struk: ${confirmError.message}`);
  }

  const updated = await getReceiptDetailForUser(supabase, userId, receiptId);
  if (!updated) {
    return {
      ok: false,
      status: 404,
      message: "Struk tidak ditemukan setelah konfirmasi.",
      errors: [],
    };
  }

  return { ok: true, detail: updated };
}

/**
 * Deletes receipt record and removes the associated private storage image (FR-24, FR-29).
 */
export async function deleteReceiptForUser(
  supabase: SupabaseClient,
  userId: string,
  receiptId: string
): Promise<boolean> {
  const existing = await getReceiptDetailForUser(supabase, userId, receiptId);
  if (!existing) {
    return false;
  }

  const { error: deleteError } = await supabase
    .from("receipts")
    .delete()
    .eq("id", receiptId)
    .eq("user_id", userId);

  if (deleteError) {
    throw new Error(`Gagal menghapus struk: ${deleteError.message}`);
  }

  if (existing.receipt.image_path) {
    await deleteReceiptImage(supabase, existing.receipt.image_path);
  }

  return true;
}

export interface ReceiptListItem {
  id: string;
  merchant: string | null;
  purchase_date: string | null;
  total: number | null;
  category: ReceiptCategory | null;
  status: "draft" | "confirmed";
  validation_warnings: ValidationWarning[];
  created_at: string;
}

export interface ReceiptListResult {
  items: ReceiptListItem[];
  pagination: {
    page: number;
    limit: number;
    totalCount: number;
    totalPages: number;
  };
}

/**
 * Lists confirmed receipts owned by userId with date, category, merchant search, and pagination.
 */
export async function listReceiptsForUser(
  supabase: SupabaseClient,
  userId: string,
  query: ReceiptListQuery
): Promise<ReceiptListResult> {
  const fromIndex = (query.page - 1) * query.limit;
  const toIndex = fromIndex + query.limit - 1;

  let builder = supabase
    .from("receipts")
    .select(
      "id, merchant, purchase_date, total, category, status, validation_warnings, created_at",
      { count: "exact" }
    )
    .eq("user_id", userId)
    .eq("status", "confirmed");

  if (query.from) {
    builder = builder.gte("purchase_date", query.from);
  }
  if (query.to) {
    builder = builder.lte("purchase_date", query.to);
  }
  if (query.category) {
    builder = builder.eq("category", query.category);
  }
  if (query.q) {
    builder = builder.ilike("merchant", `%${escapeIlikePattern(query.q)}%`);
  }

  const { data, count, error } = await builder
    .order("purchase_date", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .range(fromIndex, toIndex);

  if (error) {
    throw new Error(`Gagal memuat daftar struk: ${error.message}`);
  }

  const totalCount = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / query.limit));

  return {
    items: (data ?? []) as ReceiptListItem[],
    pagination: {
      page: query.page,
      limit: query.limit,
      totalCount,
      totalPages,
    },
  };
}

/** Lists pending draft receipts so users can resume or clean up unfinished scans. */
export async function listDraftReceiptsForUser(
  supabase: SupabaseClient,
  userId: string,
  limit = 5
): Promise<ReceiptListItem[]> {
  const { data, error } = await supabase
    .from("receipts")
    .select(
      "id, merchant, purchase_date, total, category, status, validation_warnings, created_at"
    )
    .eq("user_id", userId)
    .eq("status", "draft")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Gagal memuat daftar draf: ${error.message}`);
  }

  return (data ?? []) as ReceiptListItem[];
}

export interface CachedReceiptMatch {
  id: string;
  status: "draft" | "confirmed";
  image_path: string;
  validation_warnings: ValidationWarning[];
}

/**
 * Looks up a previously scanned receipt for the same owner and image SHA-256 hash.
 * Scoped strictly to userId to avoid leaking receipt data across accounts.
 */
export async function findCachedReceiptByHash(
  supabase: SupabaseClient,
  userId: string,
  imageHash: string
): Promise<CachedReceiptMatch | null> {
  const { data, error } = await supabase
    .from("receipts")
    .select("id, status, image_path, validation_warnings")
    .eq("user_id", userId)
    .eq("image_hash", imageHash)
    .or("status.eq.confirmed,ai_raw_json.not.is.null")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Gagal memeriksa cache gambar struk: ${error.message}`);
  }

  if (!data) {
    return null;
  }

  return data as CachedReceiptMatch;
}

export interface PotentialDuplicateReceipt {
  id: string;
  merchant: string | null;
  purchase_date: string | null;
  total: number | null;
}

export function normalizeMerchantForMatch(
  merchant: string | null | undefined
): string {
  return normalizeMerchantKey(merchant);
}

/**
 * Looks up the user's confirmed receipt history to infer a learned category
 * for the given merchant (Phase 4). Scoped strictly to userId and best-effort
 * so scan creation never fails if this lookup errors.
 */
export async function findLearnedCategoryForUser(
  supabase: SupabaseClient,
  userId: string,
  merchant: string | null | undefined
): Promise<LearnedCategoryResult | null> {
  if (!normalizeMerchantKey(merchant)) {
    return null;
  }

  const { data, error } = await supabase
    .from("receipts")
    .select("merchant, category, ai_raw_json, confirmed_at, created_at")
    .eq("user_id", userId)
    .eq("status", "confirmed")
    .not("category", "is", null)
    .order("confirmed_at", { ascending: false, nullsFirst: false })
    .limit(200);

  if (error || !data) {
    return null;
  }

  return inferLearnedCategory(merchant, data as HistoricalCategorySample[]);
}

/**
 * Finds another confirmed receipt owned by the same user with the same
 * purchase_date, total, and normalized merchant name (Phase 4 duplicate warning).
 */
export async function findPotentialDuplicateReceipt(
  supabase: SupabaseClient,
  userId: string,
  candidate: {
    excludeReceiptId: string;
    merchant: string | null;
    purchaseDate: string | null;
    total: number | null;
  }
): Promise<PotentialDuplicateReceipt | null> {
  const normalizedTarget = normalizeMerchantForMatch(candidate.merchant);
  if (
    !normalizedTarget ||
    !candidate.purchaseDate ||
    candidate.total === null ||
    candidate.total < 0
  ) {
    return null;
  }

  const { data, error } = await supabase
    .from("receipts")
    .select("id, merchant, purchase_date, total")
    .eq("user_id", userId)
    .eq("status", "confirmed")
    .eq("purchase_date", candidate.purchaseDate)
    .eq("total", candidate.total)
    .neq("id", candidate.excludeReceiptId)
    .order("created_at", { ascending: false })
    .limit(10);

  if (error || !data) {
    return null;
  }

  const match = (data as PotentialDuplicateReceipt[]).find(
    (row) => normalizeMerchantForMatch(row.merchant) === normalizedTarget
  );

  return match ?? null;
}
