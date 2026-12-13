import {
  ReceiptExtractionSchema,
  type ReceiptExtraction,
  type ValidationWarning,
} from "@/lib/ai/schemas";
import {
  getTodayWibIso,
  validateReceiptBusinessRules,
} from "@/lib/validators/receipt";

export interface DemoReceiptSample {
  id: string;
  title: string;
  scenario: string;
  imageUrl: string;
  cachedModel: string;
  extraction: ReceiptExtraction;
  validationWarnings: ValidationWarning[];
}

interface RawDemoSample {
  id: string;
  title: string;
  scenario: string;
  imageUrl: string;
  cachedModel: string;
  extraction: ReceiptExtraction;
}

const RAW_DEMO_SAMPLES: RawDemoSample[] = [
  {
    id: "minimarket-harian",
    title: "Minimarket Harian",
    scenario: "Struk rapi dengan diskon member dan total sesuai.",
    imageUrl: "/demo/minimarket-harian.svg",
    cachedModel: "gemini-2.5-flash-lite (cached)",
    extraction: {
      is_receipt: true,
      merchant: "Indomaret Sudirman 42",
      date: "2026-12-02",
      items: [
        {
          name: "Susu UHT Full Cream 1L",
          qty: 2,
          unit_price: 18500,
          subtotal: 37000,
        },
        {
          name: "Roti Tawar Gandum",
          qty: 1,
          unit_price: 19500,
          subtotal: 19500,
        },
        {
          name: "Air Mineral 1500ml",
          qty: 2,
          unit_price: 6500,
          subtotal: 13000,
        },
      ],
      subtotal: 69500,
      tax: 0,
      service_charge: 0,
      discount: 2000,
      total: 67500,
      category: "Belanja Harian",
      confidence: 0.96,
      notes: null,
    },
  },
  {
    id: "kedai-kopi",
    title: "Kedai Kopi & Pajak",
    scenario: "Struk kafe dengan service charge 5% dan pajak PB1 10%.",
    imageUrl: "/demo/kedai-kopi.svg",
    cachedModel: "gemini-2.5-flash-lite (cached)",
    extraction: {
      is_receipt: true,
      merchant: "Kedai Kopi Nusantara",
      date: "2026-12-03",
      items: [
        {
          name: "Es Kopi Susu Gula Aren",
          qty: 2,
          unit_price: 24000,
          subtotal: 48000,
        },
        {
          name: "Croissant Butter",
          qty: 1,
          unit_price: 28000,
          subtotal: 28000,
        },
        {
          name: "Teh Melati Dingin",
          qty: 1,
          unit_price: 18000,
          subtotal: 18000,
        },
      ],
      subtotal: 94000,
      tax: 9870,
      service_charge: 4700,
      discount: 0,
      total: 108570,
      category: "Makanan & Minuman",
      confidence: 0.94,
      notes: null,
    },
  },
  {
    id: "warung-buram",
    title: "Struk Pudar (Perlu Koreksi)",
    scenario:
      "Tanggal terlipat dan 1 item pudar sehingga memicu peringatan validasi.",
    imageUrl: "/demo/warung-buram.svg",
    cachedModel: "gemini-2.5-flash-lite (cached)",
    extraction: {
      is_receipt: true,
      merchant: "Warung Nasi Sederhana",
      date: null,
      items: [
        {
          name: "Nasi Ayam Bakar",
          qty: 2,
          unit_price: 28000,
          subtotal: 56000,
        },
        {
          name: "Es Jeruk Murni",
          qty: 2,
          unit_price: 10000,
          subtotal: 20000,
        },
        {
          name: "Tahu Tempe Goreng",
          qty: 1,
          unit_price: 12000,
          subtotal: 12000,
        },
      ],
      subtotal: 88000,
      tax: 0,
      service_charge: 0,
      discount: 0,
      total: 92000,
      category: "Makanan & Minuman",
      confidence: 0.54,
      notes: "Bagian tanggal terlipat dan satu baris item pudar.",
    },
  },
];

export function getDemoReceiptSamples(
  referenceDate: Date = new Date()
): DemoReceiptSample[] {
  return RAW_DEMO_SAMPLES.map((sample) => {
    const validatedExtraction = ReceiptExtractionSchema.parse(
      sample.extraction
    );
    const validationWarnings = validateReceiptBusinessRules(
      {
        merchant: validatedExtraction.merchant,
        purchase_date: validatedExtraction.date,
        items: validatedExtraction.items,
        subtotal: validatedExtraction.subtotal,
        tax: validatedExtraction.tax,
        service_charge: validatedExtraction.service_charge,
        discount: validatedExtraction.discount,
        total: validatedExtraction.total,
        category: validatedExtraction.category,
      },
      { referenceTodayWib: getTodayWibIso(referenceDate) }
    );

    return {
      id: sample.id,
      title: sample.title,
      scenario: sample.scenario,
      imageUrl: sample.imageUrl,
      cachedModel: sample.cachedModel,
      extraction: validatedExtraction,
      validationWarnings,
    };
  });
}

export function getDemoReceiptSampleById(
  id: string,
  referenceDate: Date = new Date()
): DemoReceiptSample | null {
  const sample = getDemoReceiptSamples(referenceDate).find(
    (item) => item.id === id
  );
  return sample ?? null;
}
