import { z } from "zod";
import { RECEIPT_CATEGORIES, type ValidationWarning } from "@/lib/ai/schemas";
import { parseReceiptDate } from "@/lib/parsers/date";
import { parseRupiah } from "@/lib/parsers/rupiah";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

const NullableRupiahAmountSchema = z.preprocess(
  (raw) => {
    if (raw === null || raw === undefined) {
      return null;
    }
    if (typeof raw === "string" && raw.trim() === "") {
      return null;
    }
    const parsed = parseRupiah(raw, { allowNegative: true });
    return parsed === null ? Number.NaN : parsed;
  },
  z
    .number({ message: "Nominal harus berupa angka Rupiah yang valid." })
    .int("Nominal harus berupa bilangan bulat Rupiah.")
    .min(0, "Nominal tidak boleh bernilai negatif.")
    .nullable()
);

const NonNegativeRupiahDefaultZeroSchema = z.preprocess(
  (raw) => {
    if (raw === null || raw === undefined) {
      return 0;
    }
    if (typeof raw === "string" && raw.trim() === "") {
      return 0;
    }
    const parsed = parseRupiah(raw, { allowNegative: true });
    return parsed === null ? Number.NaN : parsed;
  },
  z
    .number({ message: "Nominal harus berupa angka Rupiah yang valid." })
    .int("Nominal harus berupa bilangan bulat Rupiah.")
    .min(0, "Nominal tidak boleh bernilai negatif.")
);

const NullableIsoDateSchema = z.preprocess(
  (raw) => {
    if (raw === null || raw === undefined) {
      return null;
    }
    if (typeof raw === "string" && raw.trim() === "") {
      return null;
    }
    const parsed = parseReceiptDate(raw);
    return parsed ?? "__INVALID_DATE__";
  },
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid.")
    .nullable()
);

const NullableCategorySchema = z.preprocess(
  (raw) => {
    if (raw === null || raw === undefined) {
      return null;
    }
    if (typeof raw === "string" && raw.trim() === "") {
      return null;
    }
    return raw;
  },
  z
    .enum(RECEIPT_CATEGORIES, {
      message: "Kategori harus dipilih dari daftar yang tersedia.",
    })
    .nullable()
);

export const ReceiptItemInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Nama item tidak boleh kosong.")
    .max(200, "Nama item maksimal 200 karakter."),
  qty: z.coerce
    .number({ message: "Qty harus berupa angka." })
    .int("Qty harus bilangan bulat.")
    .min(1, "Qty minimal 1.")
    .max(10000, "Qty maksimal 10.000."),
  unit_price: NullableRupiahAmountSchema,
  subtotal: NullableRupiahAmountSchema,
});

export const ReceiptUpdateSchema = z.object({
  merchant: z.preprocess((raw) => {
    if (typeof raw !== "string") {
      return raw ?? null;
    }
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  }, z.string().max(200, "Nama toko maksimal 200 karakter.").nullable()),
  purchase_date: NullableIsoDateSchema,
  items: z
    .array(ReceiptItemInputSchema)
    .max(200, "Maksimal 200 baris item per struk."),
  subtotal: NullableRupiahAmountSchema,
  tax: NonNegativeRupiahDefaultZeroSchema,
  service_charge: NonNegativeRupiahDefaultZeroSchema,
  discount: NonNegativeRupiahDefaultZeroSchema,
  total: NullableRupiahAmountSchema,
  category: NullableCategorySchema,
});

export type ReceiptUpdateInput = z.infer<typeof ReceiptUpdateSchema>;

const BLOCKING_WARNING_CODES = new Set([
  "INVALID_DATE",
  "DATE_IN_FUTURE",
  "DATE_TOO_OLD",
  "INVALID_CATEGORY",
  "NEGATIVE_AMOUNT",
  "INVALID_QTY",
]);

/**
 * Checks whether a receipt meets minimum requirements to transition to 'confirmed'.
 * Non-blocking mismatch warnings (e.g. TOTAL_MISMATCH) remain visible but allow saving.
 */
export function getConfirmBlockingErrors(
  data: {
    merchant: string | null;
    purchase_date: string | null;
    total: number | null;
    category: string | null;
  },
  warnings: ValidationWarning[]
): string[] {
  const errors: string[] = [];

  if (!data.merchant?.trim()) {
    errors.push("Nama toko wajib diisi sebelum menyimpan.");
  }
  if (!data.purchase_date) {
    errors.push("Tanggal transaksi wajib diisi sebelum menyimpan.");
  }
  if (data.total === null) {
    errors.push("Total pengeluaran wajib diisi sebelum menyimpan.");
  }
  if (!data.category) {
    errors.push("Kategori pengeluaran wajib dipilih sebelum menyimpan.");
  }

  for (const warning of warnings) {
    if (BLOCKING_WARNING_CODES.has(warning.code)) {
      errors.push(warning.message);
    }
  }

  return Array.from(new Set(errors));
}

export function escapeIlikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, (match) => `\\${match}`);
}

const OptionalFilterDateSchema = z.preprocess(
  (raw) => {
    if (raw === null || raw === undefined) {
      return undefined;
    }
    if (typeof raw === "string" && raw.trim() === "") {
      return undefined;
    }
    const parsed = parseReceiptDate(raw);
    return parsed ?? "__INVALID_DATE__";
  },
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal filter tidak valid.")
    .optional()
);

const OptionalCategoryFilterSchema = z.preprocess(
  (raw) => {
    if (raw === null || raw === undefined) {
      return undefined;
    }
    if (typeof raw === "string" && raw.trim() === "") {
      return undefined;
    }
    return raw;
  },
  z
    .enum(RECEIPT_CATEGORIES, {
      message: "Kategori filter tidak valid.",
    })
    .optional()
);

export const ReceiptListQuerySchema = z
  .object({
    from: OptionalFilterDateSchema,
    to: OptionalFilterDateSchema,
    category: OptionalCategoryFilterSchema,
    q: z.preprocess((raw) => {
      if (typeof raw !== "string") {
        return undefined;
      }
      const trimmed = raw.trim();
      return trimmed.length > 0 ? trimmed : undefined;
    }, z.string().max(100, "Kata kunci pencarian maksimal 100 karakter.").optional()),
    page: z.coerce
      .number({ message: "Nomor halaman harus berupa angka." })
      .int("Nomor halaman harus bilangan bulat.")
      .min(1, "Nomor halaman minimal 1.")
      .default(1),
    limit: z.coerce
      .number({ message: "Batas halaman harus berupa angka." })
      .int("Batas halaman harus bilangan bulat.")
      .min(1, "Batas halaman minimal 1.")
      .max(50, "Batas halaman maksimal 50.")
      .default(10),
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    message: "Tanggal mulai tidak boleh melebihi tanggal akhir.",
    path: ["to"],
  });

export type ReceiptListQuery = z.infer<typeof ReceiptListQuerySchema>;
