import { RECEIPT_CATEGORIES, type ValidationWarning } from "@/lib/ai/schemas";
import { parseReceiptDate } from "@/lib/parsers/date";
import { formatRupiah } from "@/lib/parsers/rupiah";

export const TOTAL_TOLERANCE_RUPIAH = 100;
export const MAX_RECEIPT_AGE_YEARS = 5;

export interface ReceiptItemValidationInput {
  name: string;
  qty: number;
  unit_price: number | null;
  subtotal: number | null;
}

export interface ReceiptValidationInput {
  merchant: string | null;
  purchase_date: string | null;
  items: ReceiptItemValidationInput[];
  subtotal: number | null;
  tax: number;
  service_charge: number;
  discount: number;
  total: number | null;
  category: string | null;
}

export interface ValidateReceiptOptions {
  /** Override current WIB date (YYYY-MM-DD) for deterministic unit tests. */
  referenceTodayWib?: string;
}

const WIB_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function getTodayWibIso(now: Date = new Date()): string {
  return WIB_DATE_FORMATTER.format(now);
}

function subtractYearsIso(isoDate: string, years: number): string {
  const [yStr = "2000", mStr = "01", dStr = "01"] = isoDate.split("-");
  const targetYear = Number.parseInt(yStr, 10) - years;
  const month = Number.parseInt(mStr, 10);
  const day = Number.parseInt(dStr, 10);
  const maxDayInMonth = new Date(Date.UTC(targetYear, month, 0)).getUTCDate();
  const clampedDay = Math.min(day, maxDayInMonth);

  return `${targetYear}-${String(month).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

export function dedupeValidationWarnings(
  warnings: ValidationWarning[]
): ValidationWarning[] {
  const seen = new Set<string>();
  const result: ValidationWarning[] = [];

  for (const warning of warnings) {
    const key = `${warning.code}:${warning.field ?? ""}:${warning.item_index ?? ""}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(warning);
    }
  }

  return result;
}

/**
 * Runs business rules (FR-13, FR-17, FR-18, FR-19, FR-20) on receipt data.
 * Pure function usable both in server route handlers and client confirmation UI.
 */
export function validateReceiptBusinessRules(
  input: ReceiptValidationInput,
  options: ValidateReceiptOptions = {}
): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];
  const todayWib = options.referenceTodayWib ?? getTodayWibIso();
  const minAllowedDate = subtractYearsIso(todayWib, MAX_RECEIPT_AGE_YEARS);

  // 1. Required fields check (FR-13)
  if (!input.merchant?.trim()) {
    warnings.push({
      code: "MISSING_FIELD",
      field: "merchant",
      message: "Nama toko belum terisi. Periksa dan lengkapi nama toko.",
    });
  }

  if (!input.purchase_date) {
    warnings.push({
      code: "MISSING_FIELD",
      field: "purchase_date",
      message:
        "Tanggal transaksi belum terbaca. Periksa kembali tanggal struk.",
    });
  } else {
    // 2. Date range check in WIB (FR-18)
    const normalizedDate = parseReceiptDate(input.purchase_date);
    if (!normalizedDate) {
      warnings.push({
        code: "INVALID_DATE",
        field: "purchase_date",
        message: "Format tanggal tidak valid.",
      });
    } else if (normalizedDate > todayWib) {
      warnings.push({
        code: "DATE_IN_FUTURE",
        field: "purchase_date",
        message: "Tanggal struk tidak boleh berada di masa depan.",
      });
    } else if (normalizedDate < minAllowedDate) {
      warnings.push({
        code: "DATE_TOO_OLD",
        field: "purchase_date",
        message: `Tanggal struk lebih dari ${MAX_RECEIPT_AGE_YEARS} tahun yang lalu. Pastikan tahun sudah benar.`,
      });
    }
  }

  if (input.total === null) {
    warnings.push({
      code: "MISSING_FIELD",
      field: "total",
      message: "Nominal total belum terbaca. Periksa total akhir pada struk.",
    });
  }

  if (!input.category) {
    warnings.push({
      code: "MISSING_FIELD",
      field: "category",
      message: "Kategori belum dipilih.",
    });
  } else if (
    !(RECEIPT_CATEGORIES as readonly string[]).includes(input.category)
  ) {
    // 3. Fixed category validation (FR-20)
    warnings.push({
      code: "INVALID_CATEGORY",
      field: "category",
      message: "Kategori harus dipilih dari daftar yang tersedia.",
    });
  }

  // 4. Non-negative top-level monetary fields (FR-19)
  const monetaryFields: Array<{
    key: "subtotal" | "tax" | "service_charge" | "discount" | "total";
    label: string;
    value: number | null;
  }> = [
    { key: "subtotal", label: "Subtotal", value: input.subtotal },
    { key: "tax", label: "Pajak", value: input.tax },
    {
      key: "service_charge",
      label: "Service charge",
      value: input.service_charge,
    },
    { key: "discount", label: "Diskon", value: input.discount },
    { key: "total", label: "Total", value: input.total },
  ];

  for (const field of monetaryFields) {
    if (field.value !== null && field.value < 0) {
      warnings.push({
        code: "NEGATIVE_AMOUNT",
        field: field.key,
        actual: field.value,
        message: `${field.label} tidak boleh bernilai negatif.`,
      });
    }
  }

  // 5. Item row validation (FR-17, FR-19)
  let itemsSum: number | null = input.items.length > 0 ? 0 : null;

  input.items.forEach((item, index) => {
    if (!Number.isInteger(item.qty) || item.qty < 1) {
      warnings.push({
        code: "INVALID_QTY",
        field: "items",
        item_index: index,
        message: `Qty untuk "${item.name}" harus bilangan bulat minimal 1.`,
      });
    }

    if (
      (item.unit_price !== null && item.unit_price < 0) ||
      (item.subtotal !== null && item.subtotal < 0)
    ) {
      warnings.push({
        code: "NEGATIVE_AMOUNT",
        field: "items",
        item_index: index,
        message: `Harga item "${item.name}" tidak boleh bernilai negatif.`,
      });
    }

    if (item.subtotal === null || item.subtotal < 0) {
      itemsSum = null;
    } else if (itemsSum !== null) {
      itemsSum += item.subtotal;
    }

    if (
      Number.isInteger(item.qty) &&
      item.qty >= 1 &&
      item.unit_price !== null &&
      item.unit_price >= 0 &&
      item.subtotal !== null &&
      item.subtotal >= 0
    ) {
      const expectedItemSubtotal = item.qty * item.unit_price;
      const diff = Math.abs(expectedItemSubtotal - item.subtotal);
      if (diff > TOTAL_TOLERANCE_RUPIAH) {
        warnings.push({
          code: "ITEM_SUBTOTAL_MISMATCH",
          field: "items",
          item_index: index,
          expected: expectedItemSubtotal,
          actual: item.subtotal,
          difference: diff,
          message: `Subtotal "${item.name}" (${formatRupiah(item.subtotal)}) berbeda ${formatRupiah(diff)} dari ${item.qty} x ${formatRupiah(item.unit_price)}.`,
        });
      }
    }
  });

  // 6. Subtotal & Grand Total consistency (FR-17, tolerance Rp 100)
  if (
    itemsSum !== null &&
    input.subtotal !== null &&
    input.subtotal >= 0 &&
    Math.abs(itemsSum - input.subtotal) > TOTAL_TOLERANCE_RUPIAH
  ) {
    const diff = Math.abs(itemsSum - input.subtotal);
    warnings.push({
      code: "SUBTOTAL_MISMATCH",
      field: "subtotal",
      expected: itemsSum,
      actual: input.subtotal,
      difference: diff,
      message: `Jumlah item (${formatRupiah(itemsSum)}) berbeda ${formatRupiah(diff)} dari subtotal struk (${formatRupiah(input.subtotal)}).`,
    });
  }

  const baseSubtotal =
    itemsSum !== null
      ? itemsSum
      : input.subtotal !== null && input.subtotal >= 0
        ? input.subtotal
        : null;

  if (
    baseSubtotal !== null &&
    input.total !== null &&
    input.total >= 0 &&
    input.tax >= 0 &&
    input.service_charge >= 0 &&
    input.discount >= 0
  ) {
    const expectedTotal =
      baseSubtotal + input.tax + input.service_charge - input.discount;
    const diff = Math.abs(expectedTotal - input.total);
    if (diff > TOTAL_TOLERANCE_RUPIAH) {
      warnings.push({
        code: "TOTAL_MISMATCH",
        field: "total",
        expected: expectedTotal,
        actual: input.total,
        difference: diff,
        message: `Perhitungan item + pajak + service - diskon (${formatRupiah(expectedTotal)}) berbeda ${formatRupiah(diff)} dari total struk (${formatRupiah(input.total)}).`,
      });
    }
  }

  return dedupeValidationWarnings(warnings);
}
