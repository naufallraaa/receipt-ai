import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  ReceiptCategory,
  ReceiptExtraction,
  ValidationWarning,
} from "@/lib/ai/schemas";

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

export async function createReceiptDraft(
  supabase: SupabaseClient,
  params: {
    userId: string;
    imagePath: string;
    imageHash: string;
    extraction: ReceiptExtraction | null;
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
      category: extraction?.category ?? null,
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
