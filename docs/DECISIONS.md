# Log Keputusan Teknis (ADR) — ReceiptAI

Dokumen ini mencatat keputusan arsitektur utama, alternatif yang dipertimbangkan, serta alasan pemilihannya.

## ADR-01: Arsitektur Hybrid Next.js BFF + FastAPI AI Worker

- **Keputusan:** Memisahkan web app & BFF di Next.js 16 (root repo) dari layanan AI & pra-pemrosesan gambar di FastAPI Python (`services/ai/`).
- **Alternatif:** Menaruh semua panggilan Gemini langsung di Next.js Route Handlers.
- **Alasan:** Ekosistem Python jauh lebih matang untuk pra-pemrosesan gambar lintas perangkat (`Pillow` + `pillow-heif` untuk foto HEIC iPhone, rotasi EXIF), dan membuka jalur bersih untuk fallback OCR lokal (`PaddleOCR`) tanpa membebani runtime serverless Next.js.

## ADR-02: Supabase Auth + PostgreSQL RLS

- **Keputusan:** Menggunakan Supabase Auth terkelola yang disinkronkan ke `public.users` via trigger database, dengan Row-Level Security aktif di seluruh tabel data pengguna.
- **Alternatif:** NextAuth/Auth.js mandiri dengan tabel password hash sendiri.
- **Alasan:** Mengurangi permukaan bug keamanan autentikasi, terintegrasi langsung dengan kebijakan akses Supabase Storage bucket privat (`storage.foldername(name)[1] = auth.uid()`), dan memastikan isolasi data ditegakkan di lapisan database.

## ADR-03: Integer Rupiah Tanpa Floating Point

- **Keputusan:** Seluruh nominal harga, subtotal, pajak, service charge, diskon, dan total disimpan sebagai `integer` Rupiah dan diparsing dengan aritmetika string-digit murni (`lib/parsers/rupiah.ts` & `services/ai/app/parsers/rupiah.py`).
- **Alternatif:** Menyimpan sebagai `numeric`/`float`.
- **Alasan:** Transaksi ritel Indonesia menggunakan satuan Rupiah bulat; menghindari bug presisi IEEE-754 serta bug salah tafsir pemisah ribuan titik (`"12.500"` -> `12500`, bukan `12.5`). Pembulatan desimal (misal `",50"`) dikunci deterministik half-down (`12.500,50` -> `12500`, `12.500,51` -> `12501`) dan diuji di TS serta Python.

## ADR-04: Cache Hash Berdasarkan Bytes Unggahan Pra-FastAPI

- **Keputusan:** Menyimpan `uploadHash` (SHA-256 dari bytes gambar yang diterima `POST /api/receipts/scan`) di kolom `receipts.image_hash`, bukan hash hasil re-encode Pillow di FastAPI.
- **Alternatif:** Menyimpan hash keluaran FastAPI.
- **Alasan:** Pemeriksaan cache terjadi di Next.js *sebelum* memanggil FastAPI dan *sebelum* memotong kuota harian. Jika kolom `image_hash` menyimpan hash pasca-Pillow, unggahan ulang foto yang sama tidak akan pernah cocok dengan hash pra-Pillow.

## ADR-05: Eskalasi Terbatas Maks 1x dengan Aturan Anti-Regresi

- **Keputusan:** Eskalasi dari `gemini-3.5-flash-lite` ke `gemini-3.5-flash` hanya dipicu jika `is_receipt === true` dan (`confidence < 0.6` atau terdapat warning serius seperti `TOTAL_MISMATCH` / `MISSING_FIELD`), dibatasi maksimal 1 panggilan, dan hasil eskalasi hanya dipakai jika memiliki jumlah warning lebih sedikit (atau sama dengan confidence lebih tinggi).
- **Alasan:** Menjaga biaya/kuota free tier tetap hemat sekaligus menjamin eskalasi tidak pernah mengganti hasil yang sudah valid dengan hasil yang lebih buruk.

## ADR-06: PaddleOCR Sebagai Optional Extra (`[ocr]`)

- **Keputusan:** Menempatkan `paddleocr` dan `paddlepaddle` pada optional dependency group di `services/ai/pyproject.toml` dengan lazy import di `ocr_fallback.py`.
- **Alasan:** Binary `paddlepaddle` berukuran besar dan tidak selalu dibutuhkan di container free-tier ber-RAM kecil. Dengan lazy import, aplikasi tetap bisa di-deploy ringan (fallback otomatis ke draf input manual berbekal foto yang tersimpan) dan bisa mengaktifkan OCR lokal kapan saja hanya dengan memasang extra `[ocr]`.

## ADR-07: Proteksi Akun Demo Bersama

- **Keputusan:** Menambahkan mode publik `/demo` (3 struk contoh pre-cached, 0 kuota, 0 tulis DB) sebagai jalur coba utama, serta opsi akun demo server-side (`DEMO_ACCOUNT_EMAIL`) yang diblokir secara eksplisit dari `DELETE /api/account` (`403 DEMO_ACCOUNT_PROTECTED`).
- **Alasan:** Penguji portofolio dapat mencoba alur koreksi dan validasi dalam hitungan detik tanpa mendaftar, sementara akun demo bersama (jika diaktifkan) terlindungi dari penghapusan tidak sengaja.
