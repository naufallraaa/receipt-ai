# Arsitektur Sistem ReceiptAI

Dokumen ini menjelaskan arsitektur teknis ReceiptAI, batas tanggung jawab antar layanan, alur data utama, skema database, serta kontrol keamanan yang diimplementasikan di repositori.

## 1. Gambaran Besar

ReceiptAI memakai arsitektur **Hybrid BFF + AI Worker**:

1. **Next.js 16 (App Router) — Web UI & BFF:**
   - Menangani autentikasi sesi cookie Supabase (`proxy.ts` memakai `getClaims()`, Server Components & Route Handlers memakai `getUser()`).
   - Menangani validasi upload (ukuran & magic bytes), cache hash gambar per pengguna, pemotongan kuota harian atomik, signed URL Storage, CRUD struk, statistik dashboard, ekspor CSV, dan penghapusan akun.
2. **FastAPI (`services/ai/`) — AI & Image Preprocessing Worker:**
   - Menerima gambar dari Next.js melalui endpoint internal `POST /internal/v1/extract` yang diamankan dengan header `X-Internal-API-Key` (perbandingan constant-time `hmac.compare_digest`).
   - Melakukan pra-pemrosesan gambar (validasi, EXIF transpose, konversi HEIC/RGBA -> JPEG `<= 1500px`), ekstraksi Gemini Vision dengan retry terbatas & eskalasi maks 1x, normalisasi Rupiah/tanggal, validasi bisnis, dan fallback opsional PaddleOCR + parser aturan.
3. **Supabase — Database, Auth, & Private Storage:**
   - PostgreSQL dengan Row-Level Security (RLS) pada `users`, `receipts`, dan `receipt_items`.
   - Bucket privat `receipts` dengan kebijakan folder per `auth.uid()` dan akses klien hanya lewat signed URL berumur 15 menit.

## 2. Diagram Alur Scan Struk

```mermaid
sequenceDiagram
    actor User as Pengguna (HP / Desktop)
    participant Next as Next.js BFF (/api/receipts/scan)
    participant DB as Supabase Postgres & Storage
    participant AI as FastAPI Worker (/internal/v1/extract)
    participant Gemini as Gemini Vision API

    User->>Next: Upload foto (sudah dikompres klien <=1500px)
    Next->>Next: Verifikasi sesi (getUser) & validasi magic-bytes (<=8MB)
    Next->>Next: Hitung SHA-256 uploadHash
    Next->>DB: Cari cache (user_id, image_hash = uploadHash)
    alt Cache Hit
        DB-->>Next: Kembalikan receipt existing
        Next-->>User: 200 OK (cached: true, 0 kuota terpakai)
    else Cache Miss
        Next->>DB: RPC consume_scan_quota (atomik per-user & global WIB)
        alt Kuota Habis
            DB-->>Next: allowed = false
            Next-->>User: 429 RATE_LIMIT_EXCEEDED
        else Kuota Tersedia
            Next->>DB: Upload ke Storage privat ({userId}/{uuid}.{ext})
            Next->>AI: POST /internal/v1/extract (X-Internal-API-Key)
            AI->>AI: Pillow EXIF transpose + HEIC->JPEG + resize
            AI->>Gemini: Extract JSON (Flash-Lite, maks 1x retry)
            opt Confidence < 0.6 atau warning serius
                AI->>Gemini: Eskalasi maks 1x (Flash) + pilih hasil terbaik
            end
            opt Gemini 429 / 502 / 422
                AI->>AI: Coba fallback PaddleOCR + rule parser (jika terpasang)
            end
            AI-->>Next: JSON tervalidasi + meta + validation_warnings
            alt is_receipt = false
                Next->>DB: Hapus gambar dari Storage
                Next-->>User: 422 NOT_A_RECEIPT
            else Ekstraksi berhasil atau fallback manual (429/502)
                Next->>DB: Simpan draft receipt + items + ai_raw_json + uploadHash
                Next-->>User: 201 Created -> redirect ke /receipts/[id]/confirm
            end
        end
    end
```

## 3. Skema Basis Data & RLS

Migrasi didefinisikan di [supabase/migrations/0001_initial_schema.sql](../supabase/migrations/0001_initial_schema.sql):

- `public.users`: disinkronkan otomatis dari `auth.users` via trigger `on_auth_user_created`.
- `public.receipts`: menyimpan hasil koreksi final, `ai_raw_json` (tidak ditimpa saat pengguna mengedit), `validation_warnings`, `image_path`, `image_hash`, `status` (`draft` | `confirmed`), dan nominal Rupiah dalam kolom `integer` (`>= 0`).
- `public.receipt_items`: rincian item (`qty >= 1`, `unit_price`, `subtotal`, `position`), cascade delete dari `receipts`.
- `public.usage_counters`: penghitung kuota harian WIB (`scope_key`: `user:<uuid>` atau `global`, `day` WIB, `scan_count`). Akses dimutasi secara atomik melalui fungsi Postgres `consume_scan_quota` yang dikunci hanya untuk `service_role`.

Seluruh kebijakan RLS menggunakan bentuk `(select auth.uid()) = user_id` pada role `authenticated` untuk performa index optimal sekaligus isolasi data lintas akun.

## 4. Daftar Endpoint API (Next.js BFF)

| Method & Endpoint | Autentikasi | Ringkasan Peran |
| --- | --- | --- |
| `GET /api/health` | Publik | Cek kesehatan aplikasi |
| `GET /api/demo/samples` | Publik | 3 struk contoh pre-cached untuk `/demo` (0 kuota) |
| `POST /api/receipts/scan` | Wajib login | Upload, cache hash, kuota atomik, panggil FastAPI, buat draft |
| `GET /api/receipts` | Wajib login | Daftar struk `confirmed` (filter tanggal, kategori, search `q`, paginasi) |
| `GET /api/receipts/[id]` | Wajib login | Detail struk milik user + signed URL 15 menit |
| `PATCH /api/receipts/[id]` | Wajib login | Perbarui draf/struk + re-validasi bisnis (`ai_raw_json` tetap utuh) |
| `POST /api/receipts/[id]/confirm` | Wajib login | Validasi field wajib dan ubah status menjadi `confirmed` |
| `DELETE /api/receipts/[id]` | Wajib login | Hapus struk di DB dan gambarnya di Storage |
| `GET /api/stats/summary` | Wajib login | Agregasi total periode, kategori, tren 6 bulan, top 5 toko, 5 struk terbaru |
| `GET /api/export/csv` | Wajib login | Ekspor CSV UTF-8 BOM terfilter + proteksi formula injection |
| `GET /api/usage` | Wajib login | Sisa kuota scan harian user & global (WIB) |
| `DELETE /api/account` | Wajib login | Hapus permanen gambar Storage, `usage_counters`, dan akun Auth (diblokir untuk akun demo) |

## 5. Kontrol Keamanan & Observabilitas

- **Secret Isolation:** `GEMINI_API_KEY` hanya ada di FastAPI; `SUPABASE_SERVICE_ROLE_KEY`, `INTERNAL_SERVICE_KEY`, dan kredensial akun demo hanya ada di server Next.js.
- **Anti-Prompt-Injection:** Teks gambar diperlakukan ketat sebagai data mentah, hasil selalu diparse sebagai JSON dan divalidasi oleh Pydantic (FastAPI) serta Zod (Next.js), kategori dikunci ke enum 9 nilai tetap.
- **Logging Tanpa PII:** Log worker hanya mencatat `request_id`, `status`, `model`, `latency_ms`, `retries`, `escalated`, `fallback`, dan `is_receipt`. Isi gambar maupun teks struk tidak pernah ditulis ke log.
