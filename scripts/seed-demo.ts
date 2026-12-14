import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import type { ReceiptCategory } from "../lib/ai/schemas.ts";

interface SeedItem {
  name: string;
  qty: number;
  unit_price: number;
  subtotal: number;
}

interface SeedReceipt {
  key: string;
  merchant: string;
  daysAgo: number;
  category: ReceiptCategory;
  aiCategory: ReceiptCategory;
  tax: number;
  serviceCharge: number;
  discount: number;
  items: SeedItem[];
  confidence: number;
}

const DEMO_RECEIPTS: SeedReceipt[] = [
  {
    key: "seed-demo-01-indomaret",
    merchant: "Indomaret Sudirman 42",
    daysAgo: 1,
    category: "Belanja Harian",
    aiCategory: "Belanja Harian",
    tax: 0,
    serviceCharge: 0,
    discount: 2000,
    confidence: 0.94,
    items: [
      {
        name: "Ultra Milk Full Cream 1L",
        qty: 2,
        unit_price: 21500,
        subtotal: 43000,
      },
      {
        name: "Roti Tawar Sari Roti",
        qty: 1,
        unit_price: 16500,
        subtotal: 16500,
      },
      { name: "Aqua Botol 600ml", qty: 2, unit_price: 5000, subtotal: 10000 },
    ],
  },
  {
    key: "seed-demo-02-kopi-kenangan",
    merchant: "Kopi Kenangan Kemang",
    daysAgo: 3,
    category: "Makanan & Minuman",
    aiCategory: "Makanan & Minuman",
    tax: 6000,
    serviceCharge: 0,
    discount: 0,
    confidence: 0.92,
    items: [
      {
        name: "Kopi Kenangan Mantan Regular",
        qty: 2,
        unit_price: 19000,
        subtotal: 38000,
      },
      { name: "Croissant Butter", qty: 1, unit_price: 22000, subtotal: 22000 },
    ],
  },
  {
    key: "seed-demo-03-warung-padang",
    merchant: "RM Padang Sederhana",
    daysAgo: 6,
    category: "Makanan & Minuman",
    aiCategory: "Makanan & Minuman",
    tax: 9200,
    serviceCharge: 0,
    discount: 0,
    confidence: 0.89,
    items: [
      { name: "Nasi Rendang Sapi", qty: 2, unit_price: 32000, subtotal: 64000 },
      { name: "Ayam Pop", qty: 1, unit_price: 22000, subtotal: 22000 },
      { name: "Es Teh Tawar", qty: 2, unit_price: 3000, subtotal: 6000 },
    ],
  },
  {
    key: "seed-demo-04-pertamina",
    merchant: "SPBU Pertamina 34-12902",
    daysAgo: 11,
    category: "Transportasi",
    aiCategory: "Transportasi",
    tax: 0,
    serviceCharge: 0,
    discount: 0,
    confidence: 0.91,
    items: [
      {
        name: "Pertamax 10 Liter",
        qty: 1,
        unit_price: 129500,
        subtotal: 129500,
      },
    ],
  },
  {
    key: "seed-demo-05-apotek-k24",
    merchant: "Apotek K-24 Tebet",
    daysAgo: 18,
    category: "Kesehatan",
    aiCategory: "Belanja Harian",
    tax: 0,
    serviceCharge: 0,
    discount: 0,
    confidence: 0.85,
    items: [
      {
        name: "Vitamin C 500mg Strip",
        qty: 2,
        unit_price: 18500,
        subtotal: 37000,
      },
      { name: "Paracetamol 500mg", qty: 1, unit_price: 12000, subtotal: 12000 },
    ],
  },
  {
    key: "seed-demo-06-pln-tokopedia",
    merchant: "Tokopedia Tagihan",
    daysAgo: 35,
    category: "Tagihan & Utilitas",
    aiCategory: "Belanja Online/Fashion",
    tax: 0,
    serviceCharge: 2750,
    discount: 0,
    confidence: 0.88,
    items: [
      {
        name: "Token Listrik PLN 200rb",
        qty: 1,
        unit_price: 200000,
        subtotal: 200000,
      },
    ],
  },
];

function wibDateDaysAgo(daysAgo: number): string {
  const now = new Date();
  const shifted = new Date(now.getTime() - daysAgo * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(shifted);
}

function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const demoEmail = process.env.DEMO_ACCOUNT_EMAIL?.trim();
  const demoPassword = process.env.DEMO_ACCOUNT_PASSWORD?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib tersedia di environment."
    );
  }
  if (!demoEmail || !demoPassword) {
    throw new Error(
      "DEMO_ACCOUNT_EMAIL dan DEMO_ACCOUNT_PASSWORD wajib diisi sebelum menjalankan seed demo."
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Find or create demo auth user
  const { data: listed, error: listError } =
    await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (listError) {
    throw new Error(`Gagal membaca daftar user: ${listError.message}`);
  }

  let demoUser = listed.users.find(
    (u) => u.email?.toLowerCase() === demoEmail.toLowerCase()
  );

  if (!demoUser) {
    const { data: created, error: createError } =
      await supabase.auth.admin.createUser({
        email: demoEmail,
        password: demoPassword,
        email_confirm: true,
      });
    if (createError || !created.user) {
      throw new Error(
        `Gagal membuat akun demo: ${createError?.message ?? "User kosong"}`
      );
    }
    demoUser = created.user;
    console.log(`Akun demo dibuat: ${demoEmail} (${demoUser.id})`);
  } else {
    console.log(`Akun demo ditemukan: ${demoEmail} (${demoUser.id})`);
  }

  // 2. Upload shared valid PNG placeholder once into the demo user's private storage prefix
  const placeholderPath = `${demoUser.id}/demo-placeholder.png`;
  const iconBytes = await readFile(
    path.resolve(process.cwd(), "public/icons/icon-512.png")
  );
  const { error: uploadError } = await supabase.storage
    .from("receipts")
    .upload(placeholderPath, iconBytes, {
      contentType: "image/png",
      upsert: true,
    });
  if (uploadError) {
    throw new Error(
      `Gagal mengunggah gambar placeholder demo: ${uploadError.message}`
    );
  }

  // 3. Idempotently insert each demo receipt keyed by deterministic image_hash
  let insertedCount = 0;
  let skippedCount = 0;

  for (const seed of DEMO_RECEIPTS) {
    const hash = sha256(`${demoUser.id}:${seed.key}`);
    const { data: existing } = await supabase
      .from("receipts")
      .select("id")
      .eq("user_id", demoUser.id)
      .eq("image_hash", hash)
      .maybeSingle();

    if (existing) {
      skippedCount += 1;
      continue;
    }

    const subtotal = seed.items.reduce((sum, item) => sum + item.subtotal, 0);
    const total = subtotal + seed.tax + seed.serviceCharge - seed.discount;
    const purchaseDate = wibDateDaysAgo(seed.daysAgo);

    const aiRawJson = {
      is_receipt: true,
      merchant: seed.merchant,
      date: purchaseDate,
      items: seed.items,
      subtotal,
      tax: seed.tax,
      service_charge: seed.serviceCharge,
      discount: seed.discount,
      total,
      category: seed.aiCategory,
      confidence: seed.confidence,
      notes: null,
    };

    const { data: inserted, error: insertError } = await supabase
      .from("receipts")
      .insert({
        user_id: demoUser.id,
        merchant: seed.merchant,
        purchase_date: purchaseDate,
        subtotal,
        tax: seed.tax,
        service_charge: seed.serviceCharge,
        discount: seed.discount,
        total,
        category: seed.category,
        image_path: placeholderPath,
        image_hash: hash,
        status: "confirmed",
        ai_model: "gemini-3.5-flash-lite",
        ai_confidence: seed.confidence,
        ai_raw_json: aiRawJson,
        validation_warnings: [],
        confirmed_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (insertError || !inserted?.id) {
      throw new Error(
        `Gagal menyisipkan struk ${seed.merchant}: ${insertError?.message ?? "ID kosong"}`
      );
    }

    const itemRows = seed.items.map((item, position) => ({
      receipt_id: inserted.id,
      name: item.name,
      qty: item.qty,
      unit_price: item.unit_price,
      subtotal: item.subtotal,
      position,
    }));

    const { error: itemsError } = await supabase
      .from("receipt_items")
      .insert(itemRows);
    if (itemsError) {
      throw new Error(
        `Gagal menyisipkan item ${seed.merchant}: ${itemsError.message}`
      );
    }

    insertedCount += 1;
  }

  console.log(
    `Selesai seed demo: ${insertedCount} struk ditambahkan, ${skippedCount} sudah ada sebelumnya.`
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
