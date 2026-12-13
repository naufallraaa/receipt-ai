# Kebijakan Privasi Teknis — ReceiptAI

Dokumen ini merangkum bagaimana ReceiptAI menangani data pengguna dan foto struk belanja, selaras dengan halaman publik `/privacy` ([app/privacy/page.tsx](../app/privacy/page.tsx)).

## 1. Data yang Disimpan

- **Identitas Akun:** Alamat email dan UUID pengguna dari Supabase Auth (`public.users`).
- **Foto Struk:** Gambar terkompresi yang diunggah pengguna, disimpan di bucket privat `receipts` pada Supabase Storage.
- **Data Transaksi:** Merchant, tanggal belanja, daftar item, pajak, service charge, diskon, total Rupiah, kategori, hasil ekstraksi mentah AI (`ai_raw_json`), dan peringatan validasi (`validation_warnings`).
- **Penghitung Kuota:** Jumlah scan harian per pengguna (`usage_counters`, berbasis tanggal WIB) untuk menjaga batas pemakaian.

## 2. Pengamanan Akses & Penyimpanan Gambar

- **Nama Berkas Acak:** Setiap gambar disimpan pada path `{userId}/{uuid}.{ext}` (tidak pernah memakai nama file asli dari perangkat pengguna).
- **Bucket Privat & Signed URL:** Bucket `receipts` bersifat privat. Pratinjau foto di halaman Konfirmasi dan Detail diakses memakai signed URL berumur pendek (**15 menit / 900 detik**).
- **Row-Level Security (RLS):** Seluruh query basis data dibatasi kepemilikan `user_id` di tingkat PostgreSQL maupun di lapisan aplikasi (`user.id` selalu diambil dari sesi server, tidak pernah dari body request).

## 3. Pemrosesan AI & Pengungkapan Tier Gratis

- Gambar struk dikirim dari server (FastAPI worker) ke penyedia model vision AI (Google Gemini) untuk ekstraksi teks menjadi JSON terstruktur.
- **Pengungkapan Penting (FR-30):** Pada tier gratis penyedia AI, data yang dikirim dapat digunakan oleh penyedia untuk perbaikan produk/layanan mereka. Pengguna diingatkan di halaman `/scan`, `/settings`, dan `/privacy` untuk **menutup atau memotong informasi sensitif** (seperti nomor kartu debit/kredit, nama pribadi, atau kode member) sebelum memotret struk.
- **Mode Demo (`/demo`):** Menggunakan 3 struk sintetis yang sepenuhnya fiktif dan pre-cached, tanpa mengunggah foto asli dan tanpa mengirim data ke penyedia AI.

## 4. Kebijakan Logging Tanpa PII

- Server Next.js dan FastAPI hanya mencatat metadata operasional: `request_id`, kode status HTTP, nama model, latensi (`ms`), jumlah retry, status eskalasi/fallback, dan kode error.
- Isi foto struk, hasil teks mentah OCR, nomor kartu, dan rincian item belanja **tidak ditulis** ke log aplikasi.

## 5. Hak Penghapusan Data (FR-29)

- **Hapus Satu Struk:** Melalui `DELETE /api/receipts/[id]` atau tombol **Hapus Struk** di halaman detail/konfirmasi. Penghapusan ikut menghapus baris `receipts`, `receipt_items`, dan berkas gambarnya di Supabase Storage.
- **Hapus Seluruh Akun:** Melalui menu **Pengaturan (`/settings`)** (`DELETE /api/account` dengan konfirmasi ketik `"HAPUS"`). Proses ini menghapus:
  1. Seluruh berkas gambar pada `receipts.image_path` dan seluruh objek di folder Storage `{userId}/`.
  2. Seluruh baris `usage_counters` milik pengguna (`scope_key = 'user:<userId>'`).
  3. Akun pada Supabase Auth (`auth.admin.deleteUser`), yang otomatis menghapus berantai (`ON DELETE CASCADE`) data pada `public.users`, `public.receipts`, dan `public.receipt_items`.

## 6. Kebersihan Dataset Evaluasi

Dataset di `eval/dataset/` hanya boleh berisi struk sintetis atau foto struk yang sudah dibersihkan dari seluruh data pribadi (nomor kartu, nama pelanggan, nomor telepon, QR pembayaran pribadi).
