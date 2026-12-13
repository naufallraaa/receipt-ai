import type { SupabaseClient } from "@supabase/supabase-js";
import {
  escapeIlikePattern,
  type ReceiptListQuery,
} from "@/lib/receipts/schemas";

export interface ExportReceiptRow {
  purchase_date: string | null;
  merchant: string | null;
  category: string | null;
  subtotal: number | null;
  tax: number;
  service_charge: number;
  discount: number;
  total: number | null;
  status: "draft" | "confirmed";
}

const FORMULA_TRIGGER_REGEX = /^[=+\-@\t\r]/;
const CSV_QUOTE_NEEDED_REGEX = /[",\r\n]/;

/**
 * Neutralizes spreadsheet formula injection (FR-28 / docs/design.md 5.4)
 * and escapes CSV delimiters per RFC 4180.
 */
export function sanitizeCsvCell(
  value: string | number | null | undefined
): string {
  if (value === null || value === undefined) {
    return "";
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? String(Math.trunc(value)) : "";
  }

  const neutralized = FORMULA_TRIGGER_REGEX.test(value) ? `'${value}` : value;

  if (CSV_QUOTE_NEEDED_REGEX.test(neutralized)) {
    return `"${neutralized.replaceAll('"', '""')}"`;
  }

  return neutralized;
}

const CSV_HEADERS = [
  "Tanggal",
  "Merchant",
  "Kategori",
  "Subtotal (IDR)",
  "Pajak (IDR)",
  "Service Charge (IDR)",
  "Diskon (IDR)",
  "Total (IDR)",
  "Status",
];

/**
 * Serializes receipt rows to UTF-8 BOM CSV so Excel and Google Sheets render
 * Indonesian characters and numbers cleanly.
 */
export function buildReceiptsCsv(rows: ExportReceiptRow[]): string {
  const lines: string[] = [CSV_HEADERS.map(sanitizeCsvCell).join(",")];

  for (const row of rows) {
    const cells = [
      row.purchase_date ?? "",
      row.merchant ?? "",
      row.category ?? "",
      row.subtotal ?? "",
      row.tax,
      row.service_charge,
      row.discount,
      row.total ?? "",
      row.status === "confirmed" ? "Terkonfirmasi" : "Draf",
    ];
    lines.push(cells.map(sanitizeCsvCell).join(","));
  }

  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export async function listReceiptsForExport(
  supabase: SupabaseClient,
  userId: string,
  query: Pick<ReceiptListQuery, "from" | "to" | "category" | "q">
): Promise<ExportReceiptRow[]> {
  let builder = supabase
    .from("receipts")
    .select(
      "purchase_date, merchant, category, subtotal, tax, service_charge, discount, total, status"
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

  const { data, error } = await builder
    .order("purchase_date", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(5000);

  if (error) {
    throw new Error(`Gagal menyiapkan data ekspor CSV: ${error.message}`);
  }

  return (data ?? []) as ExportReceiptRow[];
}
