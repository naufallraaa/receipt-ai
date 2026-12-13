# ReceiptAI

Aplikasi web mobile-first untuk mencatat pengeluaran harian dari foto struk belanja Indonesia. Pengguna memotret struk minimarket, kafe, atau warung; worker AI mengekstrak nama toko, tanggal, daftar item, pajak/diskon, dan total Rupiah menjadi draf terstruktur; pengguna memverifikasi dan mengoreksi hasil tersebut sebelum masuk ke dashboard pengeluaran dan ekspor CSV.

## Fitur Utama

- **Scan Struk Mobile-First (`/scan`):** Ambil foto dari kamera HP (`capture="environment"`) atau galeri, kompres otomatis di klien (`<= 1500px`, JPEG 80%, EXIF-aware), serta validasi binary magic-bytes server (`JPEG`, `PNG`, `WEBP`, `HEIC`, maksimal 8 MB).
- **Ekstraksi Vision AI + Guardrails (`services/ai/`):**
  - Gemini Vision (`gemini-2.5-flash-lite`) dengan structured JSON output, prompt anti-prompt-injection, dan 3 contoh few-shot struk Indonesia.
  - Maksimal 1x retry jika JSON tidak valid, maksimal 1x eskalasi ke `gemini-2.5-flash` bila `confidence < 0.6` atau validasi gagal (anti-regresi: hanya mengganti hasil jika warning berkurang atau confidence meningkat).
  - Fallback opsional `PaddleOCR` + parser aturan Indonesia (`paddleocr-rules`), atau otomatis membuat draf input manual berbekal foto yang sudah tersimpan saat provider AI terkena `429`/`502`.
- **Normalisasi & Validasi Bisnis:**
  - Semua nominal disimpan dan dihitung sebagai **integer Rupiah** (tanpa float), menangani format Indonesia (`"12.500"` = `12500`, `"12.500,50"` = `12500`).
  - Validasi konsistensi total (`sum(items) + tax + service_charge - discount` toleransi Rp 100), kecocokan baris item (`qty * unit_price`), rentang tanggal WIB (tidak di masa depan, maks 5 tahun ke belakang), dan penandaan field `null` (*"Perlu diperiksa"*).
- **Halaman Konfirmasi Interaktif (`/receipts/[id]/confirm`):** Foto struk berdampingan dengan form koreksi (zoom 1x/2x di desktop, panel buka-tutup di mobile), tambah/hapus item, live re-validasi, serta penyimpanan nilai asli AI (`ai_raw_json`) terpisah dari hasil akhir koreksi pengguna.
- **Dashboard & Export CSV (`/dashboard`, `/receipts`):** Total periode, grafik batang kategori & tren garis 6 bulan (Recharts), 5 toko teratas, filter rentang tanggal/kategori/pencarian, dan ekspor CSV UTF-8 BOM dengan proteksi formula injection (`=`, `+`, `-`, `@`, tab, CR).
- **Kontrol Biaya & Privasi:**
  - Cache hash SHA-256 per pengguna agar foto yang sama tidak memanggil AI ulang dan tidak memotong kuota.
  - Kuota harian atomik berbasis WIB (`usage_counters` + Postgres RPC `consume_scan_quota`), default 10 scan/user dan 200 global per hari.
  - Penyimpanan gambar privat Supabase Storage dengan nama UUID acak & signed URL berumur 15 menit.
  - Mode **Coba Struk Contoh (`/demo`)** pre-cached tanpa daftar dan tanpa kuota, halaman **Kebijakan Privasi (`/privacy`)**, serta penghapusan per struk maupun penghapusan seluruh akun & gambar di `/settings`.

## Arsitektur Singkat

```text
[Browser / HP]
   |  (Kompres <=1500px, Auth cookie)
   v
[Next.js 16 App Router (BFF)] -----> [Supabase: Auth + Postgres RLS + Private Storage]
   |  (HTTP internal + X-Internal-API-Key)
   v
[FastAPI AI Worker (services/ai)]
   |-- Pillow + pillow-heif (EXIF transpose, HEIC -> JPEG, SHA-256)
   |-- Gemini Vision (Flash-Lite -> 1x retry -> 1x eskalasi Flash)
   |-- Fallback opsional: PaddleOCR + rule parser
```

Detail lengkap diagram alur, skema database, dan batas keamanan ada di [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Tech Stack

| Komponen | Teknologi |
| --- | --- |
| Frontend & BFF | Next.js 16 (App Router), React 19, TypeScript strict, Tailwind CSS v4, Recharts |
| AI Worker Service | FastAPI (Python 3.12), Pydantic v2, `google-genai`, Pillow, `pillow-heif`, PaddleOCR (opsional) |
| Database & Auth | Supabase (PostgreSQL + Row-Level Security, Supabase Auth, Private Storage) |
| Validasi & Tes | Zod, Vitest, Pytest / Python `unittest` |

## Menjalankan Secara Lokal

### 1. Prasyarat
- Node.js 22+ dan `pnpm`
- Python 3.12+ (untuk FastAPI AI Worker)
- Project Supabase (URL, Anon Key, Service Role Key) dan API key Google AI Studio (`GEMINI_API_KEY`)

### 2. Setup Database Supabase
Jalankan migrasi [supabase/migrations/0001_initial_schema.sql](supabase/migrations/0001_initial_schema.sql) di SQL Editor Supabase (membuat tabel `users`, `receipts`, `receipt_items`, `usage_counters`, trigger auth, kebijakan RLS, fungsi atomik `consume_scan_quota`, dan bucket privat `receipts`).

### 3. Setup Next.js (Root Repo)
```bash
cp .env.example .env.local
# Lengkapi NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
# SUPABASE_SERVICE_ROLE_KEY, AI_SERVICE_URL, dan INTERNAL_SERVICE_KEY

pnpm install
pnpm dev
```

### 4. Setup FastAPI AI Worker (`services/ai`)
```bash
cd services/ai
cp .env.example .env
# Lengkapi GEMINI_API_KEY dan INTERNAL_SERVICE_KEY (harus sama dengan Next.js)

python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
# Opsional bila ingin mengaktifkan fallback PaddleOCR lokal:
# pip install -e ".[dev,ocr]"

uvicorn app.main:app --reload --port 8000
```

## Perintah Pengujian & Evaluasi

```bash
pnpm lint          # ESLint
pnpm format:check  # Prettier
pnpm typecheck     # TypeScript strict (tsc --noEmit)
pnpm test          # Vitest (91 tes unit & integrasi)
pnpm build         # Build produksi Next.js

# Evaluasi akurasi (validasi dataset offline tanpa API key)
pnpm eval -- --dry-run

# Evaluasi akurasi live terhadap FastAPI lokal (setelah menambah foto struk bersih ke eval/dataset/)
AI_SERVICE_URL=http://localhost:8000 INTERNAL_SERVICE_KEY=<secret> pnpm eval -- --all-profiles --write-results
```

## Tantangan Teknis yang Diselesaikan

1. **Format Angka Rupiah Indonesia vs Internasional:** Di struk Indonesia titik adalah pemisah ribuan (`"12.500"` = `12500`), bukan desimal. Parser murni berbasis digit-string (tanpa float) di TypeScript dan Python menangani `"12.500"`, `"1.250.000"`, `"12.500,50"`, hingga `"12,500"` secara identik.
2. **Konsistensi Cache Hash Gambar:** Next.js menghitung SHA-256 dari bytes yang diterima sebelum mengirim ke FastAPI, lalu menyimpan hash tersebut di kolom `image_hash` (bukan hash hasil re-encode Pillow), sehingga pemeriksaan cache pra-AI selalu cocok dan menghemat kuota.
3. **Eskalasi Anti-Regresi & Degradasi Halus:** Eskalasi ke `gemini-2.5-flash` dibatasi maksimal 1x hanya saat confidence rendah atau validasi gagal, dan hasilnya hanya dipilih bila jumlah warning lebih rendah atau confidence lebih baik. Saat kuota/layanan AI gagal, sistem berdegradasi ke OCR fallback atau draf manual tanpa membuang foto pengguna.
4. **Keamanan Multi-Lapis:** Validasi magic-bytes di server, RLS `(select auth.uid()) = user_id`, pembatasan RPC kuota ke `service_role`, proteksi formula injection di CSV, proteksi penghapusan akun demo, serta pemisahan tegas teks gambar sebagai data (bukan instruksi prompt).

## Evaluasi Akurasi

Harness evaluasi (`eval/run-eval.ts`) dan metrik PRD §16 sudah siap pakai. Hasil benchmark live terhadap 30-50 foto struk asli tanpa PII akan dicatat langsung di [eval/results.md](eval/results.md) setelah dataset uji dijalankan.

## Dokumentasi Terkait

- [docs/PRD.md](docs/PRD.md) — Kebutuhan produk & kriteria selesai
- [docs/design.md](docs/design.md) — Desain teknis & UI/UX design system (Warm Monochrome + Money Green)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Arsitektur sistem & alur data
- [docs/DECISIONS.md](docs/DECISIONS.md) — Log keputusan teknis (ADR)
- [docs/PROMPTS.md](docs/PROMPTS.md) — Spesifikasi prompt & panduan evaluasi perubahan prompt
- [docs/PRIVACY.md](docs/PRIVACY.md) — Kebijakan privasi teknis & penghapusan data
- [docs/TASKS.md](docs/TASKS.md) — Daftar tugas dan log kemajuan

## Lisensi

[MIT](LICENSE)
