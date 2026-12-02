import { z } from "zod";

export const RECEIPT_CATEGORIES = [
  "Makanan & Minuman",
  "Belanja Harian",
  "Transportasi",
  "Kesehatan",
  "Hiburan",
  "Tagihan & Utilitas",
  "Pendidikan",
  "Belanja Online/Fashion",
  "Lainnya",
] as const;

export type ReceiptCategory = (typeof RECEIPT_CATEGORIES)[number];

export const ReceiptItemExtractionSchema = z.object({
  name: z.string().trim().min(1).max(200),
  qty: z.number().int().min(1).max(10000),
  unit_price: z.number().int().min(0).nullable(),
  subtotal: z.number().int().min(0).nullable(),
});

const NonNegativeIntCoercedZero = z
  .number()
  .int()
  .min(0)
  .nullable()
  .optional()
  .transform((value) => value ?? 0);

export const ReceiptExtractionSchema = z.object({
  is_receipt: z.boolean(),
  merchant: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .nullable()
    .transform((value) => value ?? null),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal harus berformat YYYY-MM-DD.")
    .nullable(),
  items: z.array(ReceiptItemExtractionSchema).max(200),
  subtotal: z.number().int().min(0).nullable(),
  tax: NonNegativeIntCoercedZero,
  service_charge: NonNegativeIntCoercedZero,
  discount: NonNegativeIntCoercedZero,
  total: z.number().int().min(0).nullable(),
  category: z.enum(RECEIPT_CATEGORIES).nullable(),
  confidence: z.number().min(0).max(1),
  notes: z
    .string()
    .max(500)
    .nullable()
    .optional()
    .transform((value) => value ?? null),
});

export const ExtractionMetaSchema = z.object({
  ai_model: z.string().min(1),
  latency_ms: z.number().int().min(0),
  retry_count: z.number().int().min(0).max(1),
  escalated: z.boolean().default(false),
  fallback_used: z.string().nullable().default(null),
  image_hash: z.string().length(64),
});

export const ValidationWarningSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  field: z.string().optional(),
  item_index: z.number().int().min(0).optional(),
  expected: z.number().int().optional(),
  actual: z.number().int().optional(),
  difference: z.number().int().optional(),
});

export const InternalExtractResponseSchema = z.object({
  extraction: ReceiptExtractionSchema,
  meta: ExtractionMetaSchema,
  validation_warnings: z.array(ValidationWarningSchema).default([]),
});

export type ReceiptItemExtraction = z.infer<typeof ReceiptItemExtractionSchema>;
export type ReceiptExtraction = z.infer<typeof ReceiptExtractionSchema>;
export type ExtractionMeta = z.infer<typeof ExtractionMetaSchema>;
export type ValidationWarning = z.infer<typeof ValidationWarningSchema>;
export type InternalExtractResponse = z.infer<
  typeof InternalExtractResponseSchema
>;
