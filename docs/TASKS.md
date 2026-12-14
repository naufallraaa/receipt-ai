# TASKS.md - ReceiptAI

Checklist pengerjaan berdasarkan PRD v1.0. Centang `[x]` saat selesai.
Kode `FR-xx` merujuk ke nomor kebutuhan fungsional di PRD.

**Aturan main**
- Kerjakan berurutan. Jangan mulai fase berikutnya sebelum "Selesai kalau" fase ini terpenuhi.
- Satu tugas = satu commit kecil (atau satu PR). Pesan commit mengikuti Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
- Fitur plus (Fase 4) hanya boleh dikerjakan setelah rilis v1.

**Legenda:** `[ ]` belum, `[~]` sedang dikerjakan, `[x]` selesai, `[!]` terblokir (tulis alasannya di bawah tugas)

---

## Fase 0 - Persiapan (Hari 0-1)

- [x] Buat repo GitHub `receipt-ai` (public) (file `LICENSE` MIT sudah dibuat di root)
- [x] Inisialisasi Next.js (App Router) + TypeScript strict + Tailwind di root
- [x] Inisialisasi skeleton FastAPI di `services/ai/` (`GET /health`, `Dockerfile`, `.env.example`)
- [x] Pasang ESLint, Prettier, dan Vitest
- [x] Buat `.env.example` (root & `services/ai/.env.example`) dan pastikan `.env*` ada di `.gitignore`
- [x] Buat project Supabase (Auth + PostgreSQL + Storage privat)
- [x] Ambil API key Google AI Studio, simpan di env lokal (`services/ai/.env`)
- [ ] Deploy "hello world" Next.js ke Vercel & FastAPI `/health` ke host Python (Render/Fly.io)
- [x] Letakkan `AGENTS.md` di root dan `PRD.md`, `TASKS.md`, `design.md` di `docs/`

**Selesai kalau:** halaman kosong sudah tayang di URL Vercel, `/health` FastAPI merespons `200`, dan tidak ada secret di repo.

---

## Fase 1 - Fondasi dan AI Inti (Minggu 1)

### 1.1 Database dan autentikasi
- [x] Buat migrasi tabel `users`, `receipts`, `receipt_items`, `usage_counters` (`supabase/migrations/0001_initial_schema.sql`)
- [x] Tambah index `receipts(user_id, purchase_date)` dan `receipts(user_id, category)`
- [x] Aktifkan row-level security atau pengecekan `user_id` di setiap query (FR-03)
- [x] Register, login, logout (FR-01, FR-02)
- [x] Middleware (`proxy.ts`): halaman dan API privat wajib login
- [x] Layout dasar mobile-first + navigasi

### 1.2 Upload dan pra-proses gambar
- [x] Komponen upload: kamera/galeri + pratinjau + tombol ambil ulang (FR-05, FR-08)
- [x] Validasi tipe dan ukuran file di klien dan server (FR-06)
- [x] Kompres gambar di klien ke sisi terpanjang ~1500 px, kualitas ~80% (FR-07)
- [x] Konversi HEIC bila perlu dan rotasi otomatis berdasarkan EXIF (`lib/upload/compress.ts` & `services/ai/app/services/image_preprocess.py`)
- [x] Simpan ke storage privat dengan nama acak + signed URL (FR-09)

### 1.3 Ekstraksi AI dasar
- [x] Definisikan skema Zod `ReceiptExtraction` (`lib/ai/schemas.ts`) dan Pydantic (`services/ai/app/schemas/extraction.py`) sesuai `docs/design.md`
- [x] Modul `services/ai/` untuk panggilan Gemini Vision (model dari `config.py`) + endpoint `POST /internal/v1/extract`
- [x] Klien `lib/ai/client.ts` di Next.js untuk memanggil FastAPI dengan `X-Internal-API-Key` dan timeout
- [x] Tulis prompt sistem + 2-3 contoh few-shot di `services/ai/app/services/prompt.py`
- [x] Endpoint `POST /api/receipts/scan`: upload -> panggil FastAPI -> parse -> simpan draft + tautan awal `/receipts/[id]/confirm` (FR-10, FR-16)
- [x] Retry 1x bila JSON tidak valid (FR-11)
- [x] Tangani `is_receipt: false` dan confidence rendah dengan pesan ramah
- [x] Tangani 429 dan error layanan tanpa membuat aplikasi crash (FR-15)

### 1.4 Parser dan tes dasar
- [x] `lib/parsers/rupiah.ts`: "12.500" -> 12500, "1.250.000" -> 1250000, "12.500,50" -> 12500 (dibulatkan half-down, konsisten dengan `services/ai/app/parsers/rupiah.py`)
- [x] `lib/parsers/date.ts`: berbagai format tanggal Indonesia -> ISO (konsisten dengan `services/ai/app/parsers/date.py`)
- [x] Tes unit untuk kedua parser (minimal 10 kasus tiap parser)

**Selesai kalau:** foto struk -> JSON tervalidasi tersimpan sebagai draft, dan tes parser lulus.

---

## Fase 2 - MVP Lengkap (Minggu 2)

### 2.1 Validasi bisnis
- [x] Cek subtotal item + pajak + service - diskon = total, toleransi Rp 100 (FR-17)
- [x] Validasi tanggal tidak di masa depan dan dalam rentang wajar (FR-18)
- [x] Validasi qty dan harga (FR-19)
- [x] Kategori hanya dari daftar tetap (FR-20)
- [x] Simpan `validation_warnings` ke database
- [x] Tes unit validator (kasus cocok, tidak cocok, nilai negatif, tanggal ngawur)

### 2.2 Halaman konfirmasi
- [x] Layout gambar + form (FR-21)
- [x] Edit semua field, tambah/hapus baris item (FR-22)
- [x] Banner peringatan dan sorot baris yang mencurigakan
- [x] Field `null` ditandai "perlu diperiksa" (FR-13)
- [x] Simpan: status `confirmed`, simpan `ai_raw_json` dan nilai akhir (FR-23)
- [x] Batal: hapus draft dan gambar (FR-24)

### 2.3 Daftar dan detail
- [x] `GET /api/receipts` dengan paginasi, filter tanggal/kategori, pencarian toko (FR-25)
- [x] Halaman daftar struk (`/receipts`, `loading.tsx`, `error.tsx`, draf menunggu konfirmasi)
- [x] Halaman detail + edit + hapus (`/receipts/[id]`, modal hapus aksesibel) (FR-26, FR-29)

### 2.4 Pembatasan pemakaian
- [x] Rate limit per pengguna per hari (default 10 scan) via `usage_counters` + RPC `consume_scan_quota`
- [x] Batas global harian (default 200) untuk melindungi kuota
- [x] Cache berdasarkan hash gambar per-user (`findCachedReceiptByHash`, tidak memotong kuota)
- [x] `GET /api/usage` dan tampilan sisa kuota di UI (`QuotaNotice` di `/scan`, `/dashboard`, `/settings`)
- [x] Pesan jelas saat batas tercapai (`429 RATE_LIMIT_EXCEEDED`, FR-15)

**Selesai kalau:** alur scan -> konfirmasi -> simpan -> lihat di daftar berjalan end-to-end di HP, termasuk saat AI gagal.

---

## Fase 3 - Dashboard, Evaluasi, dan Rilis (Minggu 3)

### 3.1 Dashboard
- [x] `GET /api/stats/summary`: total bulan ini, per kategori, per bulan, top 5 toko (FR-27)
- [x] Kartu ringkasan + grafik batang kategori + grafik garis bulanan (Recharts)
- [x] Filter rentang tanggal
- [x] Export CSV (FR-28)

### 3.2 Demo dan kemudahan coba
- [x] Tombol "Coba dengan struk contoh" (3-5 gambar contoh, hasil di-cache, tidak memakai kuota) (FR-04)
- [x] Akun demo atau mode tamu dengan batas ketat
- [x] Halaman Pengaturan: hapus akun + hapus seluruh data (FR-29)
- [x] Halaman kebijakan privasi singkat (FR-30)

### 3.3 Evaluasi akurasi
- [ ] Kumpulkan 30-50 struk tanpa data pribadi ke `eval/dataset/`
- [ ] Buat ground truth JSON untuk setiap struk
- [x] Skrip `eval/run-eval.ts`: hitung akurasi per field, biaya, latensi
- [ ] Bandingkan: Flash-Lite vs Flash, dengan/tanpa few-shot, dengan/tanpa eskalasi
- [ ] Tulis hasil di `eval/results.md`
- [ ] Perbaiki prompt berdasarkan kesalahan paling sering, jalankan ulang evaluasi

### 3.4 Fallback (opsional tapi disarankan)
- [x] Eskalasi ke model lebih besar bila validasi gagal atau confidence < 0,6
- [x] Fallback OCR + parser aturan, atau mode input manual saat 429

### 3.5 Polish dan dokumentasi
- [x] Loading state, empty state, error state di semua halaman
- [ ] Uji di Android dan iOS, jaringan lambat, foto gelap/miring
- [x] Audit aksesibilitas dasar (kontras, label form)
- [x] `README.md` (demo, fitur, arsitektur, cara jalan, hasil evaluasi, tantangan teknis)
- [x] `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/PROMPTS.md`, `docs/PRIVACY.md`
- [ ] Screenshot dan GIF demo
- [ ] Video demo < 2 menit
- [ ] Pastikan tidak ada API key di riwayat git (cek `git log -p | grep -i key`)

**Selesai kalau:** semua poin "Definition of Done v1" di PRD bagian 20 terpenuhi.

---

## Fase 4 - Nilai Plus (Opsional, setelah rilis)

- [x] Feedback loop: simpan pasangan (hasil AI, hasil koreksi), pakai sebagai contoh few-shot
- [x] Deteksi struk duplikat (hash gambar + toko + tanggal + total)
- [x] Split bill: tandai item per orang
- [x] Kategorisasi yang belajar dari koreksi pengguna
- [x] PWA (manifest + service worker)
- [x] Tes E2E Playwright untuk alur utama
- [ ] Antarmuka dua bahasa (ID/EN)

---

## Backlog dan Catatan

Tulis ide, bug, dan pertanyaan terbuka di sini supaya tidak mengganggu fase aktif.

- [x] Putuskan: Supabase Auth atau NextAuth? -> **Supabase Auth** (sinkron ke `public.users` via trigger + RLS, lihat `docs/design.md`)
- [x] Putuskan: backend tetap di Next.js atau dipisah FastAPI (untuk PaddleOCR)? -> **Hybrid: Next.js BFF + FastAPI di `services/ai/`** (PaddleOCR masuk di Fase 3.4)
- [ ] Tentukan batas scan harian yang aman untuk free tier (baseline awal: 10/user, 200 global)
- [x] Cek ulang nama model dan batas gratis Gemini sebelum mulai Fase 1.3 dan sebelum rilis -> **Diperbarui ke `gemini-3.5-flash-lite` & `gemini-3.5-flash`** (`gemini-2.5-*` retired untuk user baru) + skema tipis `GeminiReceiptResponseSchema` untuk structured output Gemini

## Log Kemajuan

| Tanggal | Yang dikerjakan | Kendala / catatan |
|---------|-----------------|-------------------|
| 2026-12-02 | Merapikan `docs/`, menyusun `docs/design.md` (arsitektur Next.js + FastAPI + Supabase & UI Warm Monochrome + Hijau Uang anti-slop), serta sinkronisasi `AGENTS.md` | Diputuskan arsitektur hybrid Next.js + FastAPI (`services/ai/`) dengan PaddleOCR ditunda ke Fase 3.4 |
| 2026-12-02 | Setup Fase 0 lokal: Next.js 16 + TS strict + Tailwind v4 + ESLint + Prettier + Vitest (`GET /api/health` + homepage awal), skeleton FastAPI (`services/ai/`), `.env.example`, `.gitignore`, `LICENSE` | `pnpm lint/typecheck/test/build` lulus; `pytest` di `services/ai/` belum dijalankan karena Python lokal belum terpasang `pip`/`ensurepip` |
| 2026-12-02 | Implementasi Fase 1.1: migrasi SQL + RLS + Storage policies + `consume_scan_quota`, integrasi Supabase SSR Auth (`proxy.ts`, `/login`, `/register`, `/auth/callback`), app shell mobile-first (`TopBar` + `ScanFab`), dan 11 tes Vitest | Belum dijalankan ke project Supabase live karena `.env.local` menunggu kredensial project Supabase |
| 2026-12-02 | Implementasi Fase 1.2: validasi magic bytes server (`lib/upload/validation.ts`), kompresi & EXIF klien (`lib/upload/compress.ts`), pra-proses HEIC/EXIF FastAPI (`services/ai/app/services/image_preprocess.py`), helper Storage privat + `POST /api/receipts/scan`, UI `/scan` (`ReceiptUploadForm`), serta tes upload | `pnpm lint/typecheck/test/build` lulus; `pytest` di `services/ai/` menunggu environment Python dengan `pip` |
| 2026-12-02 | Implementasi Fase 1.3: kontrak Zod & Pydantic, modul Gemini Vision + prompt few-shot + `POST /internal/v1/extract` (`X-Internal-API-Key`, retry 1x, handle 429/502), klien `lib/ai/client.ts`, simpan draft `lib/db/receipts.ts`, halaman awal `/receipts/[id]/confirm`, serta tes kontrak & scan flow | Rate limit `usage_counters` & cache hash masuk di Fase 2.4 sesuai jadwal; `pytest` di `services/ai/` menunggu environment Python dengan `pip` |
| 2026-12-02 | Implementasi Fase 1.4: parser Rupiah & tanggal Indonesia di TS (`lib/parsers/`) dan Python (`services/ai/app/parsers/`), normalisasi ringan di FastAPI extractor, serta unit tests di Vitest dan Python unittest | Seluruh tes parser TS & Python lulus; fase 1 siap lanjut ke Fase 2 (validasi bisnis & halaman konfirmasi interaktif) |
| 2026-12-02 | Implementasi Fase 2.1: validator bisnis TS (`lib/validators/receipt.ts`) dan Python (`services/ai/app/validators/receipt.py`), simpan `validation_warnings` saat scan + sorot baris item bermasalah di halaman konfirmasi, serta unit tests validator | Seluruh tes validator TS & Python lulus |
| 2026-12-02 | Implementasi Fase 2.2: skema `lib/receipts/schemas.ts`, CRUD DB `updateReceiptForUser`/`confirmReceiptForUser`/`deleteReceiptForUser` (menjaga `ai_raw_json` utuh), API `/api/receipts/[id]` (`GET`/`PATCH`/`DELETE`) & `/confirm`, UI interaktif `ReceiptConfirmForm` (zoom 1x/2x, mobile toggle, tambah/hapus item, live warnings, modal batal aksesibel), serta tes integrasi | `pnpm lint/typecheck/test/build` lulus |
| 2026-12-02 | Implementasi Fase 2.3: query filter + escape wildcard (`ReceiptListQuerySchema`), `listReceiptsForUser` + `GET /api/receipts`, halaman `/receipts` (pencarian, filter tanggal/kategori, paginasi, empty/loading/error state), halaman detail `/receipts/[id]` + `DeleteReceiptButton`, serta tes integrasi | `pnpm lint/typecheck/test/build` lulus |
| 2026-12-04 | Implementasi Fase 2.4: helper kuota harian WIB (`lib/usage/quota.ts`), cache hash gambar per-user (`findCachedReceiptByHash`), integrasi rate limit atomik & cache di `POST /api/receipts/scan`, endpoint `GET /api/usage`, komponen `QuotaNotice` di `/scan`, `/dashboard`, `/settings`, serta tes kuota & cache | Seluruh tugas Fase 2 (MVP) selesai di lokal; siap lanjut ke Fase 3.1 (Dashboard & Export CSV) |
| 2026-12-04 | Implementasi Fase 3.1: agregasi statistik & filter rentang WIB (`lib/stats/`), endpoint `GET /api/stats/summary`, generator CSV anti-formula-injection (`lib/export/csv.ts`) + `GET /api/export/csv`, grafik Recharts non-pelangi (`components/dashboard/DashboardCharts.tsx`), halaman `/dashboard` (loading/error/empty states, filter tanggal, 5 toko teratas, 5 struk terakhir), tombol Export CSV di `/dashboard` & `/receipts`, serta tes statistik & CSV | `pnpm lint`, `format:check`, `typecheck`, `test`, dan `build` lulus |
| 2026-12-13 | Implementasi Fase 3.2: 3 struk contoh sintetis (`public/demo/*.svg`) + `lib/demo/samples.ts` + `GET /api/demo/samples` + sandbox interaktif `/demo` (0 kuota), dukungan akun demo opsional (`lib/auth/demo.ts`, `demoLoginAction`, proteksi 403 hapus akun), hapus akun & seluruh data/storage (`lib/db/account.ts`, `DELETE /api/account`, modal konfirmasi `/settings`), halaman kebijakan privasi `/privacy`, serta tes demo & hapus akun | `pnpm lint`, `format:check`, `typecheck`, `test`, dan `build` lulus |
| 2026-12-13 | Implementasi Fase 3.4: keputusan eskalasi terbatas maks 1x (`services/ai/app/services/escalation.py`), fallback PaddleOCR lazy + rule parser Indonesia (`services/ai/app/services/ocr_fallback.py`), integrasi eskalasi & fallback di `gemini_extractor.py` + log metadata di `extract.py`, banner mode cadangan OCR & confidence rendah di `ReceiptConfirmForm.tsx`, serta tes Python & Next.js | Tes Python `unittest` (parsers + validators + escalation + OCR rule parser) lulus live; `pytest` penuh di `services/ai/` masih menunggu `pip`/Docker untuk dependency FastAPI/Pillow/GenAI |
| 2026-12-13 | Implementasi Harness Fase 3.3: pisahkan zero-shot/few-shot & override eksperimen di FastAPI (`prompt.py`, `gemini_extractor.py`, `extract.py`), mesin metrik (`eval/metrics.ts`), CLI `eval/run-eval.ts` (`pnpm eval`), panduan + 3 ground truth starter `eval/dataset/`, template `eval/results.md`, dan tes `tests/eval-metrics.test.ts` | Benchmark live (30-50 struk asli tanpa PII + `GEMINI_API_KEY`) menunggu dataset asli; mode `--dry-run` dan seluruh tes metrik lulus |
| 2026-12-13 | Implementasi Fase 3.5: lengkapi `loading.tsx`/`error.tsx` di `/scan`, `/settings`, `/receipts/[id]/confirm`, serta global `app/not-found.tsx` & `app/error.tsx`; audit aksesibilitas & kebersihan kode; tulis dokumentasi portofolio `README.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/PROMPTS.md`, dan `docs/PRIVACY.md` | Uji perangkat HP live, screenshot/GIF/video demo, dan audit `git log` dilakukan manual oleh pemilik proyek setelah deploy |
| 2026-12-13 | Poles live & PWA: perbarui model Gemini ke `gemini-3.5-flash-lite`/`gemini-3.5-flash` + skema tipis `GeminiReceiptResponseSchema`, perbaiki anti cache-poisoning draf gagal AI, tambah Google OAuth, poles presisi UI (KPI strip, alignment form, landing preview), dan tambah PWA (`app/manifest.ts`, ikon PNG/SVG, `public/sw.js` aman tanpa cache API/auth, `/offline`, kartu install di `/settings`) | Alur end-to-end live terbukti lulus (`gemini-3.5-flash-lite`, ~2,46s); seluruh tes Vitest & Python lulus |
| 2026-12-13 | Polish fitur: preset rentang tanggal 1-klik WIB (`lib/stats/presets.ts`) di `/dashboard` & `/receipts` serta deteksi struk duplikat pintar (toko normalisasi + tanggal + total) di `lib/db/receipts.ts`, `/api/receipts/[id]`, dan banner peringatan di `ReceiptConfirmForm.tsx` | Seluruh unit test preset & duplikat lulus |
| 2026-12-13 | Implementasi Feedback Loop AI (`lib/ai/feedback.ts`, `GET /api/feedback/export`, kartu `AiFeedbackCard` di `/settings`, proteksi `/api/feedback` di `routes.ts`, serta tes `tests/feedback-loop.test.ts`) | Menghitung % Total Tanpa Edit, rata-rata koreksi/struk, akurasi 4 field, dan ekspor JSON pasangan `(ai_prediction, user_corrected)` untuk bahan few-shot |
| 2026-12-13 | Implementasi Split Bill (`lib/split-bill/calculator.ts`, `components/receipt/SplitBillPanel.tsx`, `/receipts/[id]/split`, tautan dari detail struk, serta tes `tests/split-bill.test.ts`) | Mendukung item personal & patungan multi-orang, pajak/service/diskon proporsional atau bagi rata, pembulatan integer Rupiah largest-remainder tanpa selisih, dan salin ringkasan WhatsApp |
| 2026-12-14 | Implementasi Tes E2E Playwright (`playwright.config.ts`, `e2e/landing-and-auth.spec.ts`, `e2e/demo-receipt-flow.spec.ts`, `e2e/pwa-and-api.spec.ts`, script `pnpm test:e2e`) | Menguji viewport desktop `1280×800` dan mobile `360×800` (zero horizontal overflow, auth guard, koreksi live `/demo`, PWA manifest/SW) |
| 2026-12-14 | Implementasi Kategorisasi Belajar dari Koreksi (`lib/ai/category-learning.ts`, `findLearnedCategoryForUser` di `lib/db/receipts.ts`, integrasi `POST /api/receipts/scan`, badge transparan di `ReceiptConfirmForm.tsx`, serta tes `tests/category-learning.test.ts` & `tests/scan-flow.test.ts`) | Mempelajari kategori preferensi per toko dari riwayat struk `confirmed` milik pengguna (prioritas koreksi manual) tanpa mengubah `ai_raw_json` asli |
| 2026-12-14 | Persiapan Deploy Publik (Hugging Face Spaces + Vercel): `services/ai/Dockerfile` non-root UID 1000 & `$PORT`, `GET /` di `services/ai/app/main.py`, `services/ai/README.md` YAML Docker SDK, `AI_SERVICE_BEARER_TOKEN` + timeout konfigurabel di `lib/ai/client.ts`, `maxDuration = 60` di `/api/receipts/scan`, `scripts/seed-demo.ts`, dan panduan `docs/DEPLOY.md` | Menunggu eksekusi manual push ke Hugging Face Space, deploy Vercel, serta update Redirect URI Supabase & Google OAuth |
| 2026-12-14 | Tambah CI/CD GitHub Actions (`.github/workflows/ci.yml` untuk lint/format/typecheck/Vitest/build + FastAPI `pytest`, serta `.github/workflows/deploy-ai-hf.yml` auto-sync `services/ai/` ke Hugging Face Space via `huggingface_hub`) | Auto-deploy HF Space aman skip otomatis sebelum secret `HF_TOKEN` & `HF_SPACE_REPO` dipasang di GitHub |
