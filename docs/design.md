# Design Document: ReceiptAI

Versi 1.0 | Rujukan: [PRD](./PRD.md) dan [TASKS](./TASKS.md)

Dokumen ini menjadi acuan tunggal untuk arsitektur teknis dan sistem antarmuka ReceiptAI. Seluruh keputusan desain di dalamnya mengikat implementasi dari Fase 0 sampai rilis v1.

---

## Bagian A: Technical & System Design

### 1. Ringkasan Arsitektur

ReceiptAI menggunakan arsitektur **hybrid polyglot** dengan pemisahan tanggung jawab yang jelas antara web app (Next.js) dan layanan pemrosesan dokumen/AI (FastAPI):

- **Next.js App Router (Root, deploy ke Vercel):**
  Bertindak sebagai UI dan Backend-for-Frontend (BFF). Mengelola autentikasi sesi (Supabase Auth), rate limit harian, upload ke storage privat, CRUD database PostgreSQL, generasi signed URL, agregasi dashboard, dan export CSV.
- **FastAPI AI Worker (`services/ai`, deploy ke Render / Fly.io):**
  Bertindak sebagai layanan internal khusus pemrosesan gambar dan ekstraksi AI. Menangani normalisasi orientasi EXIF, konversi HEIC ke JPEG, perhitungan hash SHA-256 gambar, pemanggilan Gemini Vision API (termasuk retry JSON dan eskalasi model), normalisasi angka/tanggal, validasi bisnis, dan fallback OCR (Fase 3.4).
- **Supabase (PostgreSQL + Auth + Storage):**
  Menyimpan data terstruktur dengan Row Level Security (RLS), identitas pengguna via Supabase Auth, dan file foto struk di bucket privat.

#### Alasan Pemisahan Next.js dan FastAPI

1. **Kompatibilitas library Python untuk gambar dan OCR:** Konversi HEIC (`pillow-heif`), koreksi kemiringan/pra-proses gambar (`Pillow`), serta fallback `PaddleOCR` di Fase 3 jauh lebih stabil dan ringan dikelola di container Python terpisah daripada dipaksa masuk ke bundle serverless Vercel yang memiliki batas ukuran ketat.
2. **Keamanan kredensial terpusat:** Next.js tetap memegang kunci dan akses langsung ke database serta storage pengguna. FastAPI hanya menerima request internal dari Next.js yang membawa header `X-Internal-API-Key`, sehingga FastAPI tidak perlu mengakses database secara langsung dan tidak diekspos ke browser publik.

#### Alur Data Pemindaian Struk (`POST /api/receipts/scan`)

```text
Browser (kompresi sisi terpanjang ~1500px, kualitas ~80%)
  |
  v  multipart/form-data
Next.js Route Handler (/api/receipts/scan)
  |-- 1. Validasi sesi Supabase Auth (401 jika tidak login)
  |-- 2. Validasi MIME magic bytes & ukuran <= 8 MB (400 / 413)
  |-- 3. Hitung SHA-256 hash file
  |      |-- Jika (user_id, image_hash) sudah ada di DB: kembalikan info cache (hemat kuota)
  |-- 4. Cek & increment atomik usage_counters (per-user & global WIB -> 429 jika penuh)
  |-- 5. Upload gambar ke Supabase Storage privat: receipts/{user_id}/{uuid}.{ext}
  |-- 6. Kirim image bytes ke FastAPI: POST /internal/v1/extract (timeout 25 detik)
  |
  v
FastAPI (services/ai)
  |-- 6a. EXIF auto-rotate, konversi HEIC -> JPEG bila perlu
  |-- 6b. Panggil Gemini Vision (model dari config) dengan skema JSON ketat
  |-- 6c. Parse JSON + Pydantic (retry max 1x jika JSON rusak)
  |-- 6d. Normalisasi integer Rupiah & tanggal YYYY-MM-DD
  |-- 6e. Jalankan validasi bisnis (total vs item +- Rp 100, tanggal, qty/harga, kategori)
  |-- 6f. [Fase 3.4] Eskalasi 1x ke model lebih besar jika confidence < 0.6 / validasi gagal
  |-- 6g. [Jika 429/502] Kembalikan error terstruktur (atau hasil PaddleOCR di Fase 3.4)
  |
  v
Next.js Route Handler
  |-- 7. Simpan baris ke tabel receipts (status = 'draft', ai_raw_json, validation_warnings)
  |      dan receipt_items (atau draft kosong + gambar terlampir jika fallback manual)
  |-- 8. Buat signed URL berumur pendek (15 menit)
  |-- 9. Kembalikan 201 Created { receipt, signed_url, fallback_mode }
```

#### Strategi Free Tier dan Cold Start FastAPI

- **MVP (Fase 1-2):** Image Docker `services/ai` hanya memasang dependensi ringan (`fastapi`, `uvicorn`, `pydantic`, `google-genai`, `pillow`, `pillow-heif`, `python-multipart`). PaddleOCR belum dipasang di Fase 1-2 agar image tetap kecil dan startup cepat.
- **Healthcheck dan Timeout:** FastAPI menyediakan `GET /health`. Next.js memasang `AbortSignal.timeout(25000)` saat memanggil FastAPI. Jika FastAPI sedang bangun dari kondisi idle (*cold start*), UI menampilkan status progres yang jelas dan tombol coba ulang tanpa menghapus pratinjau foto pengguna.
- **Catatan Urutan Eksekusi Scan:** Jika hash ditemukan di cache milik `user_id` yang sama, `usage_counters` tidak ditambah. Jika AI mengembalikan error layanan (`502`) atau kuota penyedia AI habis (`429`), Next.js tetap menyimpan `draft` kosong berisi `image_path` sehingga pengguna bisa langsung mengisi manual dengan foto tetap tampil di halaman Konfirmasi.

---

### 2. Struktur Repositori

```text
receipt-ai/
├── AGENTS.md                     # Panduan agen coding (tetap di root)
├── README.md
├── .env.example
├── package.json                  # Next.js App Router di root (Vercel zero-config)
├── next.config.ts
├── tsconfig.json
├── docs/
│   ├── PRD.md
│   ├── TASKS.md
│   ├── design.md
│   ├── ARCHITECTURE.md
│   ├── DECISIONS.md
│   ├── PROMPTS.md
│   └── PRIVACY.md
├── app/
│   ├── (auth)/                   # /login, /register
│   ├── (app)/                    # /dashboard, /scan, /receipts, /receipts/[id], /settings
│   ├── demo/                     # /demo (struk contoh tanpa login)
│   └── api/                      # Route Handlers (BFF)
├── components/
│   ├── ui/                       # Primitif UI (Button, Input, Card, Banner, Modal)
│   ├── receipt/                  # UploadZone, ReceiptPreview, ConfirmForm, ItemsEditor
│   └── dashboard/                # SummaryMetric, CategoryBarChart, MonthlyLineChart
├── lib/
│   ├── ai/                       # Client HTTP ke FastAPI, skema Zod ReceiptExtraction
│   ├── auth/                     # Helper sesi Supabase, pengecekan kepemilikan
│   ├── db/                       # Query builder / Supabase server client
│   ├── parsers/                  # Normalisasi Rupiah & tanggal
│   └── validators/               # Aturan bisnis (dipakai ulang saat user edit/confirm)
├── services/
│   └── ai/                       # Layanan FastAPI terisolasi
│       ├── Dockerfile
│       ├── pyproject.toml
│       ├── .env.example
│       ├── app/
│       │   ├── main.py
│       │   ├── config.py
│       │   ├── routers/
│       │   ├── schemas/
│       │   ├── services/
│       │   ├── parsers/
│       │   └── fallback/
│       └── tests/
├── supabase/
│   └── migrations/
├── eval/
│   ├── dataset/
│   ├── run-eval.ts
│   └── results.md
└── tests/
```

---

### 3. Model Data Final & Revisi Skema PostgreSQL

Model data di bawah menyempurnakan skema awal di [PRD](./PRD.md) bagian 13 agar kompatibel dengan Supabase Auth, mendukung cache hash gambar yang aman secara privasi, serta mencegah race condition rate limit.

```sql
-- 1. Tabel users disinkronkan otomatis dari auth.users Supabase via trigger
create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.users (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Tabel receipts
create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  merchant text,
  purchase_date date,
  subtotal integer check (subtotal is null or subtotal >= 0),
  tax integer not null default 0 check (tax >= 0),
  service_charge integer not null default 0 check (service_charge >= 0),
  discount integer not null default 0 check (discount >= 0),
  total integer check (total is null or total >= 0),
  category text,
  image_path text not null,
  image_hash text,
  status text not null check (status in ('draft', 'confirmed')) default 'draft',
  ai_model text,
  ai_confidence numeric(4,3),
  ai_raw_json jsonb,
  validation_warnings jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);

create index idx_receipts_user_date
  on public.receipts (user_id, purchase_date desc);

create index idx_receipts_user_category
  on public.receipts (user_id, category);

create index idx_receipts_user_hash
  on public.receipts (user_id, image_hash)
  where image_hash is not null;

-- 3. Tabel receipt_items
create table public.receipt_items (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.receipts(id) on delete cascade,
  name text not null,
  qty integer not null default 1 check (qty > 0),
  unit_price integer check (unit_price is null or unit_price >= 0),
  subtotal integer check (subtotal is null or subtotal >= 0),
  position integer not null default 0
);

create index idx_receipt_items_receipt
  on public.receipt_items (receipt_id, position);

-- 4. Tabel usage_counters (acuan hari dalam zona waktu Asia/Jakarta)
create table public.usage_counters (
  user_id uuid not null references public.users(id) on delete cascade,
  day date not null,
  scan_count integer not null default 0 check (scan_count >= 0),
  primary key (user_id, day)
);

create index idx_usage_counters_day
  on public.usage_counters (day);
```

#### Aturan Penting pada Data Layer

1. **Row Level Security (RLS):** Aktif di seluruh tabel (`users`, `receipts`, `receipt_items`, `usage_counters`). Kebijakan memastikan pengguna hanya dapat membaca, menyisipkan, mengubah, dan menghapus baris dengan `auth.uid() = user_id` (dan untuk `receipt_items` melalui `exists` ke `receipts.user_id = auth.uid()`).
2. **Cache Hash Per-User (`image_hash`):** Pencarian cache dibatasi ke `(user_id, image_hash)` agar hasil ekstraksi milik satu pengguna tidak pernah bocor ke pengguna lain yang kebetulan mengunggah gambar yang sama.
3. **Rate Limit Atomik:** Pengecekan dan penambahan `scan_count` dilakukan di satu fungsi Postgres (`consume_scan_quota(p_user_id uuid, p_user_limit int, p_global_limit int)`) menggunakan tanggal `(now() at time zone 'Asia/Jakarta')::date`. Fungsi mengunci/menghitung total global hari ini dan baris user agar dua request bersamaan tidak menembus batas.
4. **Draf Yatim (*Orphan Drafts*):** Daftar struk utama dan kalkulasi dashboard hanya menghitung baris dengan `status = 'confirmed'`. Draf yang tidak pernah dikonfirmasi dapat dilanjutkan dari tautan draf atau dibersihkan bila dibatalkan (`DELETE /api/receipts/:id` ikut menghapus file di Supabase Storage).
5. **Storage Privat:** Bucket `receipts` bersifat **private**. Path file memakai format `{user_id}/{receipt_id}.{ext}` tanpa nama file asli perangkat. Signed URL berumur 15 menit (900 detik) dibuat on-demand di server saat membuka halaman Konfirmasi atau Detail.

---

### 4. Kontrak API

#### 4.1 Standar Respons Error (Next.js BFF)

Seluruh endpoint mengembalikan JSON konsisten saat gagal:

```json
{
  "error": {
    "code": "RATE_LIMIT_EXCEEDED",
    "message": "Batas scan harian Anda sudah tercapai. Anda tetap dapat mencatat pengeluaran secara manual.",
    "details": {}
  }
}
```

Mapping HTTP status:
- `400`: Input tidak valid / tipe file ditolak / Zod validation gagal (`VALIDATION_ERROR`)
- `401`: Sesi tidak valid atau kedaluwarsa (`UNAUTHORIZED`)
- `404`: Struk tidak ditemukan atau bukan milik pengguna (`NOT_FOUND`)
- `413`: Ukuran file melebihi 8 MB (`PAYLOAD_TOO_LARGE`)
- `422`: Gambar bukan struk (`NOT_A_RECEIPT`) atau output AI gagal divalidasi (`UNPROCESSABLE_EXTRACTION`)
- `429`: Batas harian pengguna/global atau kuota penyedia AI tercapai (`RATE_LIMIT_EXCEEDED`, `AI_QUOTA_EXCEEDED`)
- `502`: Layanan FastAPI atau Gemini tidak merespons (`AI_SERVICE_UNAVAILABLE`)

#### 4.2 Daftar Endpoint Publik Next.js (`/api/*`)

| Method | Endpoint | Auth | Fungsi Utama |
| --- | --- | --- | --- |
| `POST` | `/api/receipts/scan` | Wajib | Upload gambar, cek kuota & cache hash, simpan ke Storage, panggil FastAPI, buat `draft` |
| `GET` | `/api/receipts` | Wajib | Daftar struk `confirmed` dengan query `from`, `to`, `category`, `q`, `page`, `limit` |
| `GET` | `/api/receipts/:id` | Wajib | Detail struk (`draft` atau `confirmed`) + item + `signed_url` baru |
| `PATCH` | `/api/receipts/:id` | Wajib | Update field struk dan daftar item, hitung ulang `validation_warnings` di server |
| `POST` | `/api/receipts/:id/confirm` | Wajib | Validasi ulang input akhir, ubah `status = 'confirmed'`, set `confirmed_at` |
| `DELETE` | `/api/receipts/:id` | Wajib | Hapus record di Postgres dan hapus objek gambar di Supabase Storage |
| `GET` | `/api/stats/summary` | Wajib | Agregasi `confirmed` (query `from`, `to`): total periode, per kategori, tren 6 bulan, top 5 merchant |
| `GET` | `/api/export/csv` | Wajib | Unduh CSV transaksi `confirmed` sesuai filter tanggal (dengan proteksi CSV formula injection) |
| `GET` | `/api/usage` | Wajib | Sisa kuota harian user dan status ketersediaan kuota global |
| `DELETE` | `/api/account` | Wajib | Hapus seluruh file gambar milik user di Storage, lalu hapus akun dari `auth.users` |
| `GET` | `/api/demo/samples` | Publik | Mengembalikan daftar 3-5 struk contoh beserta hasil ekstraksi pre-cached (0 kuota AI) |

#### 4.3 Kontrak Internal (`Next.js -> FastAPI`)

- **Endpoint:** `POST /internal/v1/extract`
- **Auth:** Header wajib `X-Internal-API-Key: <INTERNAL_SERVICE_KEY>` (perbandingan constant-time di FastAPI).
- **Request:** `multipart/form-data` berisi field `file` (image bytes) dan opsional `escalate` (`false` default).
- **Response `200 OK`:**

```json
{
  "extraction": {
    "is_receipt": true,
    "merchant": "Indomaret",
    "date": "2026-11-28",
    "items": [
      {
        "name": "Aqua 600ml",
        "qty": 2,
        "unit_price": 4000,
        "subtotal": 8000
      }
    ],
    "subtotal": 8000,
    "tax": 0,
    "service_charge": 0,
    "discount": 0,
    "total": 8000,
    "category": "Makanan & Minuman",
    "confidence": 0.92,
    "notes": null
  },
  "meta": {
    "ai_model": "gemini-2.5-flash-lite",
    "latency_ms": 1840,
    "retry_count": 0,
    "escalated": false,
    "fallback_used": null
  },
  "validation_warnings": []
}
```

- **Status Error FastAPI:**
  - `400`: File bukan gambar valid / gagal didekode (`INVALID_IMAGE`)
  - `422`: JSON AI tetap gagal parse setelah 1x retry (`INVALID_AI_OUTPUT`)
  - `429`: Rate limit dari Google AI Studio (`PROVIDER_RATE_LIMITED`)
  - `502`: Error upstream atau timeout (`UPSTREAM_ERROR`)

---

### 5. Pipeline AI, Parser, dan Aturan Validasi

#### 5.1 Daftar Kategori Tetap

Seluruh ekstraksi AI, filter daftar struk, dan grafik memakai 9 kategori tetap dari [PRD](./PRD.md) bagian 11:
`Makanan & Minuman`, `Belanja Harian`, `Transportasi`, `Kesehatan`, `Hiburan`, `Tagihan & Utilitas`, `Pendidikan`, `Belanja Online/Fashion`, `Lainnya`.

#### 5.2 Normalisasi Angka Rupiah dan Tanggal

- **Parser Rupiah (`lib/parsers/rupiah.ts` & `services/ai/app/parsers/rupiah.py`):**
  - Menghapus prefiks `Rp`, `IDR`, spasi, serta simbol non-angka kecuali titik, koma, dan tanda minus di awal.
  - Aturan Indonesia: titik adalah pemisah ribuan, koma adalah pemisah desimal. Contoh: `"Rp 12.500"` -> `12500`, `"1.250.000"` -> `1250000`, `"12.500,50"` -> `12501` atau `12500` (konsisten dibulatkan dengan `Math.round` / integer terdekat; catat tepat satu aturan pembulatan saat unit test ditulis di Fase 1.4).
  - Menangani string polos `"12500"` -> `12500`, string kosong atau huruf acak -> `null`.
- **Parser Tanggal:**
  - Menerima `YYYY-MM-DD`, `DD/MM/YYYY`, `DD-MM-YYYY`, `DD MMM YYYY` (singkatan bulan Indonesia seperti `Agu`, `Okt`, `Des`, maupun Inggris) -> keluaran wajib string ISO `YYYY-MM-DD` atau `null` jika tidak valid (misal `2026-02-30`).

#### 5.3 Aturan Validasi Bisnis (`validation_warnings`)

Validasi dijalankan di FastAPI setelah ekstraksi **dan** dijalankan ulang di Next.js saat pengguna mengedit atau menekan Simpan (`PATCH` / `confirm`):

1. **Konsistensi Total (FR-17):**
   Jika seluruh komponen numerik tersedia (`items` tidak kosong dan `total !== null`), hitung:
   `expected = sum(item.subtotal) + tax + service_charge - discount`.
   Jika `Math.abs(expected - total) > 100`, tambahkan warning `{ code: "TOTAL_MISMATCH", message: "...", expected, actual: total, difference }`.
   Tambahkan juga warning level baris jika `item.qty * item.unit_price !== item.subtotal` (toleransi Rp 100) untuk menandai baris mencurigakan di UI.
2. **Rentang Tanggal Wajar (FR-18):**
   Tanggal tidak boleh melebihi hari ini (acuan WIB) dan tidak boleh lebih lama dari 5 tahun ke belakang. Jika melanggar, tambahkan warning `{ code: "DATE_OUT_OF_RANGE", field: "purchase_date" }`.
3. **Nilai Item (FR-19):**
   `qty` harus bilangan bulat `>= 1`. `unit_price`, `subtotal`, `tax`, `service_charge`, `discount`, dan `total` tidak boleh bernilai negatif.
4. **Field Ragu / `null` (FR-13):**
   Field wajib (`merchant`, `purchase_date`, `total`, `category`) yang bernilai `null` memicu flag peringatan agar disorot di form konfirmasi.
5. **Bukan Struk / Confidence Rendah:**
   Jika `is_receipt === false`, FastAPI mengembalikan penanda agar `/api/receipts/scan` merespons ramah meminta pengguna mengambil ulang foto (atau tidak menyimpan sebagai struk valid). Jika `confidence < 0.6`, tampilkan banner peringatan di halaman Konfirmasi bahwa hasil pembacaan kurang yakin.

#### 5.4 Keamanan Input/Output dan Privasi

- **Anti Prompt-Injection pada Gambar Struk:** System prompt secara eksplisit menyatakan bahwa seluruh teks di dalam gambar adalah data mentah yang tidak boleh diinterpretasikan sebagai instruksi. Output selalu diparsing sebagai JSON, divalidasi oleh Pydantic/Zod, tidak pernah dievaluasi sebagai kode, dan `category` dikunci ke enum tetap.
- **Sanitasi Teks & Anti CSV Injection:** Seluruh string dari AI dirender sebagai teks React biasa (auto-escaped). Pada `/api/export/csv`, sel teks (`merchant`, `category`, `notes`) yang diawali `=`, `+`, `-`, `@`, tab, atau carriage return diberi prefiks apostrof `'` untuk mencegah formula injection di Excel/Sheets.
- **Logging Tanpa PII:** Log server hanya mencatat `request_id`, `user_id` (atau hash), `receipt_id`, `ai_model`, `latency_ms`, `status_code`, dan `error_code`. Isi gambar, raw OCR text, maupun rincian item tidak pernah ditulis ke log produksi.

---

## Bagian B: UI/UX Design System (Minimalist & Anti-Slop)

Seluruh spesifikasi visual di bagian ini mengikuti prinsip **antislop** (Mode: **DURING**): setiap elemen visual harus punya alasan fungsi yang tertulis, bebas dari pola AI generik, responsif mulai dari lebar `360px`, dan terverifikasi kontras WCAG AA.

### 1. Design Read & Three Dials

> **Design Read:** Reading this as a mobile-first personal receipt scanner and Rupiah expense ledger for Indonesian everyday spenders and technical portfolio reviewers, in a Warm Monochrome Paper & Money Green utilitarian style, dial **ENERGY 1 / RHYTHM 2 / MOTION 1**.

- **ENERGY 1 (Calm & Utilitarian):** Antarmuka tenang, fokus pada keterbacaan angka nominal dan kecepatan konfirmasi struk tanpa gimmick visual.
- **RHYTHM 2 (Consistent with Deliberate Hierarchy Breaks):** Layar kerja harian (Scan, Konfirmasi, Daftar Struk) konsisten dan padat manfaat; halaman Landing dan ringkasan Dashboard memiliki variasi skala dan whitespace untuk menegaskan fokus utama.
- **MOTION 1 (Functional State Feedback Only):** Transisi cepat (`150ms`) untuk hover, focus, drawer/modal, dan indikator loading proses AI. Tidak ada animasi parallax, floating, bounce, atau pulse berulang tanpa trigger.

#### Lima Lever Identitas Visual

1. **Satu titik fokus per layar:** Di Dashboard fokusnya adalah Total Pengeluaran Bulan Ini + tombol Scan; di Konfirmasi fokusnya adalah Form Koreksi & pencocokan Total; di Scan fokusnya adalah Area Ambil/Pratinjau Foto.
2. **Kontras hierarki lewat tipografi & spasi:** Membedakan label kecil, nama toko, dan nominal total menggunakan ukuran, ketebalan, serta perataan `tabular-nums`, bukan memakai kotak warna-warni.
3. **Whitespace sebagai struktur:** Padding dan jarak antar blok memisahkan kelompok data secara alami tanpa perlu kartu bersarang (*card-in-card-in-card*).
4. **Satu aksen tunggal:** Hijau Uang (`#1B5E3F`) hanya dipakai untuk aksi utama (*Scan Struk*, *Simpan*, *Masuk*), link aktif, dan seri utama grafik.
5. **Identity Motif ("Kertas Kas & Tinta"):** Latar kertas hangat (`#FAF9F6`), garis pembatas tipis `1px solid #E5E3DC` menyerupai garis buku kas, dan nominal Rupiah dalam `IBM Plex Mono` rata kanan (`tabular-nums`).

---

### 2. Palet Warna (Terverifikasi WCAG AA)

Aktif palette dibatasi **3 warna inti netral hangat + 1 warna aksen** (plus warna semantik khusus status validasi/error agar masalah pada struk langsung terbaca tanpa bergantung pada warna saja).

| Token | Hex | Peran | Alasan Pemilihan (R-31) | Rasio Kontras Terukur |
| --- | --- | --- | --- | --- |
| `--bg-canvas` | `#FAF9F6` | Latar halaman utama | Mengurangi silau putih murni dan memberi kesan kertas catatan kas yang nyaman di mata | - |
| `--bg-surface` | `#FFFFFF` | Latar kartu form, tabel item, modal | Memisahkan area input/konten aktif dari kanvas tanpa perlu drop shadow tebal | - |
| `--bg-subtle` | `#F3F1EC` | Latar baris hover, header tabel, chip pasif | Memberi kontras permukaan ringan untuk pengelompokan baris angka | - |
| `--border-hairline` | `#E5E3DC` | Pembatas antar baris dan kartu pasif | Menggantikan shadow besar dengan garis kas tipis yang rapi | - |
| `--border-control` | `#8A857C` | Border input form & kontrol interaktif | Memenuhi standar non-text contrast WCAG (>= 3.0:1) agar batas input mudah ditemukan | `3.67:1` vs `#FFFFFF`, `3.48:1` vs `#FAF9F6` |
| `--text-primary` | `#1C1917` | Teks utama, judul, nominal Rupiah | Arang hangat dengan keterbacaan sangat tinggi di atas kanvas maupun kartu | `16.61:1` vs `#FAF9F6`, `17.49:1` vs `#FFFFFF` |
| `--text-secondary` | `#57534E` | Label field, tanggal, metadata | Menurunkan hierarki teks pendukung sambil tetap lolos jauh di atas ambang AA | `7.25:1` vs `#FAF9F6`, `7.63:1` vs `#FFFFFF` |
| `--accent-primary` | `#1B5E3F` | Tombol aksi utama, FAB, link aktif, fokus | Hijau uang kertas yang netral, dewasa, dan langsung mengasosiasikan ke catatan keuangan | `7.72:1` (`#FFFFFF` di atas `#1B5E3F`), `7.33:1` vs `#FAF9F6` |
| `--accent-hover` | `#144830` | Hover/active state tombol utama | Memberi umpan balik tekan yang jelas dan kontras semakin kuat | `10.50:1` (`#FFFFFF` di atas `#144830`) |
| `--accent-tint` | `#EBF5EF` | Latar status `confirmed` / chip aktif | Penanda status ringan tanpa warna mencolok | `8.17:1` dengan teks `#14532D` |
| `--status-warn-bg` / `--status-warn-text` | `#FEF7E6` / `#92400E` | Banner peringatan total tidak cocok & field `null` | Membedakan koreksi yang perlu dicek dari error fatal; border `#B45309` (`5.02:1` vs `#FFFFFF`) | `6.64:1` (`#92400E` di atas `#FEF7E6`) |
| `--status-danger-bg` / `--status-danger-text` | `#FEF2F2` / `#991B1B` | Pesan error gagal API & tombol hapus destruktif | Memberi sinyal bahaya yang tegas; tombol hapus solid `#B91C1C` dengan teks putih | `7.60:1` (`#991B1B` di atas `#FEF2F2`), `6.47:1` (`#FFFFFF` di atas `#B91C1C`) |

**Aturan Grafik (Recharts):**
- Grafik batang per kategori tidak memakai warna pelangi: kategori dengan pengeluaran tertinggi memakai `--accent-primary` (`#1B5E3F`), kategori lainnya memakai `#78716C` (`4.80:1` di atas `#FFFFFF`), sehingga seluruh bar lolos non-text contrast `>= 3:1` dan menjaga palet tetap disiplin.
- Grafik garis bulanan memakai garis tunggal `--accent-primary` (`#1B5E3F`) ketebalan `2px` di atas gridline tipis `#E5E3DC`.

---

### 3. Tipografi & Skala Ukuran

- **Font Utama (`--font-sans`):** `Plus Jakarta Sans` (di-load via `next/font/google`, weights `400, 500, 600, 700`).
  - *Alasan (R-06):* Dirancang dengan proporsi jelas untuk teks antarmuka Bahasa Indonesia di layar sempit, menghindarkan tampilan dari font default AI seperti `Inter` atau `Geist`.
- **Font Angka & Metadata (`--font-mono`):** `IBM Plex Mono` (weights `400, 500, 600`).
  - *Alasan (R-06):* Dipakai secara terarah hanya untuk nominal Rupiah (`Rp 12.500`), kuantitas item, tanggal, serta sisa kuota harian dengan `font-variant-numeric: tabular-nums` agar deretan angka sejajar vertikal seperti struk kasir dan mutasi rekening, bukan untuk heading besar bergaya terminal.

| Peran Tipografi | Font | Skala Mobile (360px+) -> Desktop | Weight | Keterangan |
| --- | --- | --- | --- | --- |
| Angka Total Utama (Dashboard / Konfirmasi) | `IBM Plex Mono` | `clamp(1.5rem, 4vw, 2rem)` (`24px-32px`) | `600` | `tabular-nums`, tracking `-0.02em` |
| Heading Halaman (`h1`) | `Plus Jakarta Sans` | `clamp(1.25rem, 2.5vw, 1.5rem)` (`20px-24px`) | `600` | Tracking `-0.015em`, line-height `1.25` |
| Judul Bagian (`h2`) | `Plus Jakarta Sans` | `1rem` (`16px`) | `600` | Line-height `1.4` |
| Body / Input Form | `Plus Jakarta Sans` | `0.9375rem` (`15px`) - `1rem` (`16px`) | `400` | Minimal `16px` di `<input>` mobile agar iOS Safari tidak auto-zoom |
| Label Field & Metadata | `Plus Jakarta Sans` | `0.8125rem` (`13px`) | `500` | Selalu memakai `--text-secondary` `#57534E` (`>= 7.25:1`) |
| Nominal di Daftar & Tabel Item | `IBM Plex Mono` | `0.875rem` (`14px`) | `500` | `tabular-nums`, rata kanan |

---

### 4. Navigasi, Layout Responsif, dan Komponen

#### 4.1 Struktur Navigasi (Top Bar Sederhana + FAB Scan)

- **Top Bar (tinggi ringkas `56px`, latar `#FAF9F6`, border bawah `1px solid #E5E3DC`):**
  - Berisi maksimal 3 tujuan nyata saat sudah login:
    1. **ReceiptAI** (kembali ke `/dashboard`)
    2. **Riwayat** (ke `/receipts`)
    3. **Pengaturan** (ke `/settings`)
  - Ketiga item muat rapi satu baris di lebar `360px` tanpa ikon yang tidak perlu dan tanpa hamburger menu tersembunyi. Saat belum login (Landing/Demo), top bar hanya berisi **ReceiptAI** dan **Masuk** (atau tombol **Daftar** yang relevan).
- **Floating Action Button (FAB) Scan Struk:**
  - Posisi: kanan bawah (`bottom: 20px`, `right: 20px`), memperhatikan `env(safe-area-inset-bottom)`.
  - Bentuk: Pill ringkas bertuliskan **Scan Struk** + ikon kamera yang relevan (`min-height: 48px`, padding horizontal `18px`), latar `#1B5E3F`, teks `#FFFFFF`, shadow ringan elevasi (`0 4px 12px rgba(28, 25, 23, 0.14)`).
  - **Aturan visibilitas:** FAB hanya muncul di `/dashboard` dan `/receipts`. Di `/scan`, `/receipts/[id]/confirm`, dan `/settings`, FAB disembunyikan agar tidak menghalangi tombol form di bagian bawah layar.
  - Kontainer halaman yang menampilkan FAB wajib diberi `padding-bottom: 88px` agar konten terakhir (misal item paling bawah di daftar) tidak pernah tertutup FAB.

#### 4.2 Breakpoints Berbasis Konten

- **Compact (`< 640px`, acuan uji `360px`):** Satu kolom penuh, padding sisi `16px`, kartu daftar struk memakai susunan vertikal rapat (tidak memaksa tabel multi-kolom yang menyebabkan scroll horizontal).
- **Medium (`640px - 1023px`, tablet / laptop kecil):** Grid 2 kolom untuk dua grafik di Dashboard; daftar struk tetap lega tanpa teks melar.
- **Expanded (`>= 1024px`, desktop):** Lebar konten dibatasi `max-w-5xl` (`1024px`) di tengah agar tidak melebar kosong; halaman Konfirmasi menggunakan split view 2 kolom (foto struk sticky `42%` di kiri, form koreksi `58%` di kanan).

#### 4.3 Aturan Komponen & Aksesibilitas

- **Radius konsisten (R-11):** `6px` untuk input, button standar, dan banner; `10px` untuk container kartu/modal; `9999px` hanya untuk status chip ringkas dan FAB.
- **Tap Target & Jarak (R-03):** Setiap tombol, tautan nav, dan kontrol item (tambah/hapus baris) memiliki area sentuh minimal `44 x 44 px` dengan celah minimal `8px` antar tombol berdekatan.
- **Keyboard & Focus (R-32):** Dilarang memakai `outline: none` tanpa pengganti. Seluruh elemen interaktif memakai `:focus-visible` ring `2px solid #1B5E3F` dengan `outline-offset: 2px`. Modal konfirmasi hapus harus mengembalikan fokus dan dapat ditutup dengan tombol `Escape`.
- **Status Tidak Pernah Hanya Warna:** Setiap peringatan validasi, field `null`, atau error API wajib disertai teks penjelasan dan penanda ikon/teks (bukan hanya border merah atau kuning).
- **Ikonografi (R-04):** Tidak memakai ikon sparkle, robot, petir, atau AI orb. Jika memakai ikon fungsional (kamera, hapus, peringatan, kalender), gunakan satu paket ikon dengan ketebalan stroke seragam dan hanya pada kontrol yang terbantu secara fungsional.

---

### 5. Spesifikasi Layar Utama & 3 State Wajib

Setiap tampilan data di bawah wajib mengimplementasikan **Empty state** (menjelaskan penyebab dan satu aksi lanjutan), **Loading state** (menjelaskan proses yang sedang berlangsung), dan **Error state** (menjelaskan apa yang gagal dan tombol aksi pemulihan).

#### 5.1 Landing & Autentikasi (`/`, `/login`, `/register`)

- **Komposisi:** Fokus langsung pada nilai guna nyata tanpa bagian fiktif (tidak ada bar logo "Trusted By", tidak ada angka statistik buatan, tidak ada testimoni fiktif, tidak ada 3 kartu fitur identik).
  - Atas: Judul singkat spesifik fungsi produk + deskripsi dua kalimat tentang alur foto struk -> cek hasil -> rekap pengeluaran.
  - Aksi utama yang jelas (R-15): **Coba Struk Contoh** (langsung ke `/demo` tanpa daftar), **Masuk ke Akun**, dan **Buat Akun** (plus opsi **Masuk Akun Demo** jika diaktifkan di Fase 3.2).
  - Pratinjau produk nyata: Tampilan cuplikan form konfirmasi struk atau contoh alur nyata (bukan placeholder abu-abu atau fake terminal).
- **Form Login / Register:** Label jelas di atas input, validasi password minimal 8 karakter ditampilkan langsung dengan teks deskriptif, pesan error auth jelas (misal email/kata sandi salah), tombol submit disabled disertai teks saat loading (*"Memproses masuk..."*).

#### 5.2 Dashboard (`/dashboard`)

- **Pekerjaan utama layar:** Menjawab dalam 3 detik berapa pengeluaran bulan ini, ke mana perginya, dan apakah ada struk terbaru yang perlu dicek.
- **Susunan blok:**
  1. **Ringkasan Utama:** Total pengeluaran bulan berjalan dalam `IBM Plex Mono` besar + jumlah struk bulan ini + filter rentang tanggal + info sisa kuota scan hari ini (misal `8/10 scan tersisa hari ini`).
  2. **Dua Grafik dengan Pertanyaan Konkret:**
     - *"Pengeluaran per kategori bulan ini"* (Recharts horizontal/vertical bar chart).
     - *"Tren pengeluaran 6 bulan terakhir"* (Recharts line chart).
  3. **5 Struk Terakhir:** Baris ringkas berisi Merchant, Tanggal, Kategori, dan Total rata kanan, plus tautan ke **Lihat semua struk**.
- **3 State Wajib:**
  - *Empty (pengguna baru):* *"Belum ada struk bulan ini. Foto struk pertama Anda atau coba dengan struk contoh."* dengan tombol **Scan Struk Pertama**.
  - *Loading:* Indikator teks *"Memuat ringkasan pengeluaran..."* dan placeholder struktur yang proporsional.
  - *Error:* *"Gagal memuat data ringkasan."* dengan tombol **Muat Ulang**.

#### 5.3 Scan Struk (`/scan`)

- **Pekerjaan utama layar:** Mengambil/memilih foto struk yang terbaca jelas dan mengirimnya tanpa kehilangan gambar jika jaringan bermasalah.
- **Komponen:**
  1. Area pilih gambar dengan dua tombol jelas (`>= 44px`): **Buka Kamera** (`capture="environment"`) dan **Pilih dari Galeri**, plus batas ukuran & format yang dijelaskan singkat (*JPEG, PNG, WEBP, atau HEIC, maksimal 8 MB*).
  2. Setelah dipilih: **Pratinjau Gambar** + tombol **Ambil Ulang** + tombol utama **Proses Struk**.
  3. Catatan privasi ringkas tepat di bawah tombol proses: informasi bahwa pada free tier penyedia AI gambar diproses di server AI untuk ekstraksi, dan saran menutupi nomor kartu sensitif.
- **3 State / Kegagalan Khusus:**
  - *Loading bertahap:* Teks berubah sesuai tahap nyata: *"Mengompres foto..."* -> *"Mengunggah gambar..."* -> *"Membaca item dan total struk..."* (tombol terkunci agar tidak double-submit).
  - *Error `is_receipt: false` / foto buram:* Pesan ramah *"Gambar tidak terbaca sebagai struk belanja. Pastikan struk terlihat utuh dan cukup terang."* dengan tombol **Ambil Ulang** tetap aktif.
  - *Error `429` / `502` (kuota habis atau AI gangguan):* Pesan jelas *"Kuota scan otomatis sedang penuh. Foto Anda tetap tersimpan untuk dicatat manual."* dengan tombol **Lanjut Isi Manual** menuju halaman Konfirmasi berbekal foto tersebut.

#### 5.4 Konfirmasi & Koreksi (`/receipts/[id]/confirm`)

- **Pekerjaan utama layar:** Membandingkan foto struk asli dengan hasil bacaan AI, membetulkan bagian yang ragu/salah, lalu menyimpan.
- **Layout:**
  - **Desktop:** Sticky image viewer di kiri (dilengkapi tombol zoom 1x/2x sederhana agar struk panjang mudah dibaca) + form koreksi di kanan.
  - **Mobile (`360px`):** Panel pratinjau struk dapat diperluas/perkecil (*"Lihat foto struk"*) di bagian atas yang menempel atau mudah dibuka tutup saat mengetik agar keyboard HP tidak menutupi field yang sedang diedit (`scroll-margin-bottom` memadai).
- **Penandaan Validasi:**
  - Banner peringatan amber di atas form bila `validation_warnings` tidak kosong (misal: *"Jumlah item ditambah pajak berbeda Rp 2.000 dari total struk. Periksa baris yang ditandai."*).
  - Field `null` (misal merchant atau tanggal gagal terbaca) mendapat border `--border-control` / aksen peringatan dan label kecil bertuliskan *"Perlu diperiksa"*.
  - Daftar item di mobile ditampilkan sebagai baris ringkas (Nama item di atas; Qty, Harga Satuan, Subtotal sejajar rapi di bawah + tombol hapus `44x44px`) agar tidak meluber ke kanan di `360px`.
  - Tombol aksi bawah: **Simpan Pengeluaran** (`#1B5E3F`) dan **Batalkan Draf** (membuka konfirmasi singkat atau menghapus draft & gambar).

#### 5.5 Daftar Struk (`/receipts`)

- **Pekerjaan utama layar:** Mencari struk tertentu, memfilter menurut tanggal/kategori, dan mengekspor CSV.
- **Kontrol:** Input pencarian nama toko, filter kategori, filter tanggal dari-sampai, dan tombol **Export CSV** (menjalankan unduhan `/api/export/csv` sesuai filter aktif).
- **3 State Wajib:**
  - *Empty (belum ada data vs hasil filter kosong dibedakan!):* Jika belum ada struk sama sekali, tampilkan ajakan scan. Jika kosong karena filter, tampilkan *"Tidak ada struk yang cocok dengan filter ini."* + tombol **Reset Filter**.
  - *Loading:* *"Memuat daftar struk..."*
  - *Error:* *"Gagal mengambil daftar struk."* + tombol **Coba Lagi**.

#### 5.6 Detail Struk (`/receipts/[id]`)

- Menampilkan gambar struk (via signed URL), rincian item, pajak, service charge, diskon, total, badge status (`Terkonfirmasi` / `Draf`), serta tombol **Edit** dan **Hapus Struk** (modal konfirmasi dengan `Escape` support dan fokus kembali).

#### 5.7 Pengaturan & Privasi (`/settings`)

- Menampilkan email akun, **Sisa Kuota Scan Hari Ini** (`IBM Plex Mono`), ringkasan kebijakan pemrosesan gambar & free-tier AI (FR-30), dan bagian **Hapus Akun** (meminta konfirmasi teks/tombol tegas bahwa seluruh data dan foto struk akan terhapus permanen).

---

### 6. Daftar Larangan Anti-Slop & Copywriting UI

Aturan berikut wajib lolos pada setiap PR UI (selaras dengan `antislop` Delivery Gate):

1. **Bahasa UI natural dan spesifik (R-02, R-15, R-16):**
   - Dilarang memakai karakter em dash (`—`) di seluruh copy UI. Gunakan koma, titik, atau titik dua.
   - Dilarang memakai kata klise AI (*"AI Powered"*, *"Seamless"*, *"Revolutionary"*, *"Cerdas"*, *"Instan tanpa batas"*).
   - Dilarang memakai label CTA generik (*"Get Started"*, *"Mulai Sekarang"* tanpa konteks, *"Try Now"*, *"Pelajari Lebih Lanjut"*). Gunakan label aksi nyata: *"Scan Struk"*, *"Coba Struk Contoh"*, *"Simpan Pengeluaran"*, *"Export CSV"*.
2. **Bebas dekorasi kosong (R-04, R-09, R-10, R-12, R-13):**
   - Tidak ada ikon emoji di heading, tombol, atau daftar.
   - Tidak ada capsule badge bertuliskan *"AI"*, *"Beta"*, atau *"New"* dengan dot berkedip.
   - Tidak ada gradien warna, glassmorphism menumpuk, atau garis warna dekoratif di sisi kiri kartu yang tidak membawa arti status.
3. **Kejujuran data (R-17, R-18, R-38):**
   - Dilarang menampilkan angka statistik fiktif, nama toko/orang contoh seperti `John Doe` / `Acme Corp` di placeholder yang terlihat seperti data sungguhan. Placeholder input harus jelas deskriptif, misalnya `Contoh: Indomaret Kemang` atau `email@contoh.id`.
4. **Checklist Delivery Gate sebelum UI dianggap selesai:**
   - Cek semua pasangan warna baru dengan script `contrast-check.py` (minimal `4.5:1` teks normal, `3.0:1` teks besar dan batas komponen).
   - Uji lebar `360px` (tidak ada horizontal scroll), zoom `200%`, dan navigasi keyboard penuh (`Tab`, `Enter`, `Space`, `Escape`).
   - Klik semua kontrol interaktif dan pastikan 3 state (Empty, Loading, Error) bekerja nyata.
