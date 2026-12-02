# PRD: ReceiptAI - Pemindai Struk dan Pencatat Pengeluaran Berbasis AI

Versi 1.0 | Dokumen proyek portofolio fullstack + AI | Status: Draft

## 1. Ringkasan Produk

**ReceiptAI** adalah aplikasi web mobile-first yang memungkinkan pengguna memotret struk belanja, lalu AI membaca isi struk (toko, tanggal, daftar item, harga, total) dan mengubahnya menjadi data pengeluaran terstruktur. Pengguna memeriksa dan mengoreksi hasilnya, kemudian data tersimpan dan tampil di dashboard pengeluaran.

**Masalah yang diselesaikan:** mencatat pengeluaran secara manual itu membosankan, sehingga kebanyakan orang berhenti mencatat. Struk fisik mudah hilang dan sulit direkap.

**Solusi:** foto struk, AI mengekstrak data, pengguna cukup konfirmasi.

**Tujuan proyek (portofolio):** menunjukkan kemampuan fullstack (auth, database, upload file, dashboard, deploy) sekaligus integrasi AI yang matang (structured output, validasi, fallback, evaluasi akurasi, kontrol biaya), bukan sekadar membungkus API.

## 2. Latar Belakang dan Masalah

- Pencatatan keuangan manual memakan waktu dan sering ditinggalkan.
- Struk di Indonesia beragam: thermal pudar (Indomaret, Alfamart), nota warung tulisan tangan atau cetak sederhana, struk restoran dengan pajak dan service charge.
- Format angka Indonesia memakai titik sebagai pemisah ribuan (12.500 = dua belas ribu lima ratus), yang sering salah dibaca sistem generik.
- Model vision modern mampu membaca gambar langsung dan mengembalikan JSON, sehingga alur ini menjadi realistis dibangun oleh developer solo.

## 3. Tujuan dan Non-Tujuan

### 3.1 Tujuan

1. Pengguna dapat mengubah foto struk menjadi catatan pengeluaran dalam kurang dari 30 detik (di luar waktu mengoreksi).
2. Akurasi ekstraksi field **total** minimal 90% pada dataset uji 30-50 struk.
3. Aplikasi tetap berfungsi saat kuota AI habis (fallback dan pesan ramah).
4. Seluruh stack berjalan di tier gratis dan bisa didemokan publik tanpa biaya bocor.
5. Repositori memiliki README, laporan evaluasi akurasi, dan video demo singkat.

### 3.2 Non-Tujuan (di luar cakupan v1)

- Melatih atau fine-tuning model sendiri.
- Integrasi rekening bank atau e-wallet.
- Aplikasi native iOS/Android (cukup web responsif/PWA).
- Fitur multi-mata-uang dan konversi kurs.
- Fitur kolaborasi keluarga/tim (kecuali split bill di fase lanjutan).
- Pembayaran dan langganan berbayar.

## 4. Target Pengguna dan Persona

### Persona 1: Rani, mahasiswa (21 tahun)

Belanja sering di minimarket dan warung. Ingin tahu uang bulanan habis ke mana. Malas mengetik, nyaman memotret pakai HP.

### Persona 2: Budi, pekerja kantoran (28 tahun)

Mengumpulkan struk untuk klaim reimburse. Butuh rekap per bulan dan export CSV.

### Persona 3: Recruiter/penilai portofolio

Ingin mencoba demo dalam 1-2 menit tanpa daftar panjang. Butuh tombol **Coba dengan struk contoh** dan **Login demo**.

## 5. User Stories

| ID | Sebagai | Saya ingin | Supaya |
| --- | --- | --- | --- |
| US-01 | Pengguna baru | mendaftar dan login dengan email | datanya tersimpan aman di akun saya |
| US-02 | Pengguna | memotret atau mengunggah foto struk | tidak perlu mengetik manual |
| US-03 | Pengguna | melihat hasil ekstraksi AI di form yang bisa diedit | saya bisa membetulkan kesalahan sebelum disimpan |
| US-04 | Pengguna | diberi peringatan jika total tidak cocok dengan jumlah item | saya tahu bagian mana yang mungkin salah baca |
| US-05 | Pengguna | melihat daftar struk saya dengan filter tanggal dan kategori | saya mudah mencari catatan lama |
| US-06 | Pengguna | melihat grafik pengeluaran per kategori dan per bulan | saya paham pola belanja saya |
| US-07 | Pengguna | mengekspor data ke CSV | saya bisa mengolahnya di spreadsheet |
| US-08 | Pengguna | menghapus struk beserta gambarnya | privasi saya terjaga |
| US-09 | Pengunjung demo | mencoba dengan struk contoh tanpa mendaftar | saya bisa menilai aplikasinya dengan cepat |
| US-10 | Pengguna | mendapat pesan jelas jika foto buram atau kuota habis | saya tahu apa yang harus dilakukan |

## 6. Ruang Lingkup Fitur

### 6.1 MVP (wajib, Minggu 1-2)

- Autentikasi (register, login, logout).
- Upload gambar struk (kamera/galeri) dengan kompresi di sisi klien.
- Ekstraksi AI menjadi JSON terstruktur.
- Halaman konfirmasi yang bisa diedit.
- Validasi otomatis (total vs jumlah item, format tanggal, nilai negatif).
- Penyimpanan struk dan item ke database.
- Daftar struk dan halaman detail.
- Rate limit dan batas ukuran file.

### 6.2 Fase 2 (Minggu 3)

- Dashboard grafik (per kategori, per bulan).
- Filter dan pencarian.
- Export CSV.
- Struk contoh dan login demo.
- Skrip evaluasi akurasi dan laporan.
- Fallback OCR (opsional).

### 6.3 Fase 3 (nilai plus, opsional)

- Feedback loop: simpan pasangan (hasil AI, hasil koreksi) untuk contoh few-shot.
- Deteksi struk duplikat.
- Split bill (tandai item per orang).
- Kategorisasi yang belajar dari koreksi pengguna.
- PWA (bisa dipasang di layar HP).

## 7. Kebutuhan Fungsional

### 7.1 Autentikasi

- **FR-01** Sistem menyediakan register dengan email dan password (minimal 8 karakter), login, dan logout.
- **FR-02** Password disimpan dalam bentuk hash (bcrypt/argon2) atau memakai penyedia auth terkelola.
- **FR-03** Semua endpoint data memerlukan sesi yang valid dan hanya mengembalikan data milik pengguna tersebut.
- **FR-04** Tersedia akun demo atau mode tamu dengan batas penggunaan ketat.

### 7.2 Upload dan Pra-pemrosesan

- **FR-05** Pengguna dapat mengambil foto langsung dari kamera HP atau memilih dari galeri.
- **FR-06** Format yang didukung: JPEG, PNG, WEBP, HEIC (dikonversi). Ukuran maksimal 8 MB sebelum kompresi.
- **FR-07** Klien mengompres gambar ke sisi terpanjang sekitar 1500 px dan kualitas sekitar 80% sebelum upload.
- **FR-08** Sistem menampilkan pratinjau gambar dan tombol ambil ulang sebelum dikirim.
- **FR-09** Gambar disimpan di object storage dengan nama acak (bukan nama asli file), akses lewat signed URL.

### 7.3 Ekstraksi AI

- **FR-10** Backend mengirim gambar ke model vision dengan instruksi sistem dan skema output JSON yang tetap.
- **FR-11** Output AI harus divalidasi dengan skema (Zod/Pydantic). Jika gagal parse, sistem mencoba ulang maksimal 1 kali, lalu menampilkan pesan error yang ramah.
- **FR-12** Field yang diekstrak: merchant, tanggal, daftar item (nama, qty, harga satuan, subtotal), pajak, service charge, diskon, total, kategori, dan confidence.
- **FR-13** Jika AI ragu pada suatu field, field diisi `null` dan ditandai untuk diperiksa pengguna.
- **FR-14** Angka dalam format Indonesia (titik ribuan, koma desimal) dinormalisasi menjadi integer Rupiah.
- **FR-15** Jika kuota AI habis (HTTP 429) atau layanan gagal, sistem menampilkan pesan dan, bila tersedia, menjalankan fallback OCR atau mengarahkan ke input manual.
- **FR-16** Hasil ekstraksi disimpan sebagai `draft` sebelum dikonfirmasi pengguna.

### 7.4 Validasi

- **FR-17** Sistem memeriksa bahwa jumlah subtotal item + pajak + service - diskon sama dengan total (toleransi Rp 100). Jika tidak cocok, tampilkan peringatan dan sorot baris yang mencurigakan.
- **FR-18** Tanggal tidak boleh di masa depan dan harus dalam rentang wajar (misalnya maksimal 5 tahun ke belakang).
- **FR-19** Qty harus bilangan bulat positif, harga tidak boleh negatif.
- **FR-20** Kategori dipilih dari daftar tetap (lihat bagian 11).

### 7.5 Konfirmasi dan Penyimpanan

- **FR-21** Halaman konfirmasi menampilkan gambar struk di samping form hasil ekstraksi (atas-bawah di mobile).
- **FR-22** Pengguna dapat mengedit semua field, menambah dan menghapus baris item, lalu menekan Simpan.
- **FR-23** Saat disimpan, status berubah menjadi `confirmed`. Sistem menyimpan juga nilai asli dari AI dan nilai akhir (untuk evaluasi dan feedback loop).
- **FR-24** Pengguna dapat membatalkan, yang menghapus draft dan gambarnya.

### 7.6 Daftar, Detail, dan Dashboard

- **FR-25** Daftar struk dengan paginasi, urut terbaru, filter rentang tanggal, kategori, dan pencarian nama toko.
- **FR-26** Halaman detail menampilkan gambar, item, total, dan tombol edit/hapus.
- **FR-27** Dashboard menampilkan total pengeluaran bulan ini, grafik batang per kategori, grafik garis per bulan, dan 5 toko teratas.
- **FR-28** Export CSV untuk rentang tanggal yang dipilih.

### 7.7 Privasi dan Penghapusan

- **FR-29** Pengguna dapat menghapus satu struk atau seluruh akunnya, termasuk gambar di storage.
- **FR-30** Halaman kebijakan singkat menjelaskan bagaimana gambar diproses dan disimpan, dan bahwa pada free tier penyedia AI dapat memakai data untuk perbaikan produk.

## 8. Kebutuhan Non-Fungsional

| Aspek | Target |
| --- | --- |
| Performa | Waktu ekstraksi p95 di bawah 10 detik; halaman daftar muncul di bawah 2 detik |
| Responsif | Mobile-first, nyaman di layar 360 px |
| Keamanan | HTTPS, API key hanya di server, validasi input, row-level security atau pengecekan kepemilikan data, proteksi CSRF/XSS |
| Biaya | Tetap di tier gratis; rate limit mencegah kuota jebol |
| Ketersediaan | Degradasi halus: aplikasi tetap bisa dipakai (input manual) saat AI tidak tersedia |
| Aksesibilitas | Kontras cukup, label form jelas, navigasi keyboard dasar |
| Observabilitas | Log error terstruktur, pencatatan latensi dan kegagalan ekstraksi |
| Kualitas kode | Linting, TypeScript strict, tes unit untuk parser angka dan validator |

## 9. Alur Pengguna

### 9.1 Alur utama

1. Pengguna login.
2. Menekan **Scan Struk** dan memotret atau memilih gambar.
3. Klien mengompres gambar dan mengunggahnya.
4. Backend memeriksa rate limit, menyimpan gambar, memanggil AI, memvalidasi hasil, dan menyimpan draft.
5. Pengguna melihat halaman konfirmasi dengan peringatan validasi (jika ada).
6. Pengguna mengedit seperlunya lalu menekan **Simpan**.
7. Struk muncul di daftar dan dihitung di dashboard.

### 9.2 Alur kegagalan

- **Foto buram atau bukan struk:** AI mengembalikan confidence rendah atau `is_receipt: false`, sistem menampilkan pesan agar mengulang foto.
- **Kuota habis (429):** pesan ramah, tawarkan fallback OCR atau input manual.
- **JSON tidak valid:** coba ulang sekali, lalu input manual dengan gambar tetap terlampir.
- **Upload gagal/jaringan putus:** tampilkan tombol coba lagi, gambar tidak hilang dari pratinjau.

## 10. Desain Layar (Wireframe Tekstual)

1. **Landing/Login:** tagline, tombol Login, tombol Coba Demo.
2. **Dashboard:** kartu total bulan ini, grafik kategori, grafik bulanan, daftar 5 struk terakhir, tombol mengambang **Scan**.
3. **Scan:** tombol kamera/galeri, pratinjau, tombol Kirim dan Ambil Ulang, indikator loading dengan pesan progres.
4. **Konfirmasi:** gambar struk, form (toko, tanggal, kategori), tabel item yang bisa diedit, ringkasan total, banner peringatan validasi, tombol Simpan dan Batal.
5. **Daftar Struk:** filter, pencarian, kartu/baris per struk, paginasi, tombol Export CSV.
6. **Detail Struk:** gambar, rincian, tombol Edit dan Hapus.
7. **Pengaturan:** hapus akun, kebijakan privasi, sisa kuota scan hari ini.

## 11. Kategori Pengeluaran

Makanan & Minuman, Belanja Harian, Transportasi, Kesehatan, Hiburan, Tagihan & Utilitas, Pendidikan, Belanja Online/Fashion, Lainnya.

## 12. Arsitektur dan Tech Stack

| Lapisan | Pilihan | Alasan |
| --- | --- | --- |
| Frontend | Next.js (App Router) + TypeScript + Tailwind | Satu repo untuk UI dan API, deploy mudah |
| Grafik | Recharts | Sederhana dan cukup |
| Backend | Route handler Next.js (atau FastAPI jika ingin Python) | Minim setup |
| Database | PostgreSQL di Supabase atau Neon (free tier) | Relasional, cocok untuk laporan |
| Storage | Supabase Storage atau Cloudinary | Free tier, signed URL |
| Auth | Supabase Auth atau NextAuth | Tidak perlu membangun dari nol |
| AI utama | Gemini Flash/Flash-Lite via Google AI Studio (free tier) | Vision langsung, gratis untuk skala demo |
| AI fallback | PaddleOCR/Tesseract + parser aturan (opsional) | Tetap jalan saat kuota habis |
| Validasi | Zod (atau Pydantic) | Memastikan output AI sesuai skema |
| Rate limit | Upstash Redis free tier atau tabel penghitung di database | Membatasi biaya |
| Deploy | Vercel (Hobby) | Gratis, CI otomatis dari GitHub |
| Tes | Vitest/Jest, Playwright (opsional) | Kualitas dan kepercayaan |

### Diagram alur data (teks)

Browser (kompres gambar) -> API `/api/receipts/scan` -> cek auth + rate limit -> simpan gambar ke Storage -> panggil model AI -> validasi skema + aturan bisnis -> simpan draft di PostgreSQL -> kembalikan hasil ke browser -> pengguna konfirmasi -> `/api/receipts/:id/confirm` -> status confirmed.

## 13. Model Data

```sql
create table users (
  id uuid primary key,
  email text unique not null,
  created_at timestamptz default now()
);

create table receipts (
  id uuid primary key,
  user_id uuid references users(id) on delete cascade,
  merchant text,
  purchase_date date,
  subtotal integer,
  tax integer default 0,
  service_charge integer default 0,
  discount integer default 0,
  total integer,
  category text,
  image_path text,
  status text check (status in ('draft','confirmed')) default 'draft',
  ai_model text,
  ai_confidence numeric,
  ai_raw_json jsonb,        -- hasil asli AI, untuk evaluasi
  validation_warnings jsonb,
  created_at timestamptz default now(),
  confirmed_at timestamptz
);

create table receipt_items (
  id uuid primary key,
  receipt_id uuid references receipts(id) on delete cascade,
  name text not null,
  qty integer default 1,
  unit_price integer,
  subtotal integer,
  position integer
);

create table usage_counters (
  user_id uuid references users(id) on delete cascade,
  day date,
  scan_count integer default 0,
  primary key (user_id, day)
);
```

Catatan: semua nominal disimpan sebagai **integer Rupiah** (tanpa desimal) untuk menghindari kesalahan floating point. Tambahkan index pada `receipts(user_id, purchase_date)` dan `receipts(user_id, category)`.

## 14. Spesifikasi API

| Method | Endpoint | Fungsi |
| --- | --- | --- |
| POST | `/api/receipts/scan` | Upload gambar, jalankan AI, hasilkan draft |
| GET | `/api/receipts` | Daftar struk (query: from, to, category, q, page) |
| GET | `/api/receipts/:id` | Detail struk |
| PATCH | `/api/receipts/:id` | Edit draft atau struk |
| POST | `/api/receipts/:id/confirm` | Ubah status menjadi confirmed |
| DELETE | `/api/receipts/:id` | Hapus struk dan gambarnya |
| GET | `/api/stats/summary` | Total bulan ini, per kategori, per bulan, top merchant |
| GET | `/api/export/csv` | Export CSV (query: from, to) |
| GET | `/api/usage` | Sisa kuota scan harian pengguna |
| DELETE | `/api/account` | Hapus akun dan seluruh datanya |

Kode status: 200/201 sukses, 400 input tidak valid, 401 belum login, 404 tidak ditemukan, 413 file terlalu besar, 422 hasil AI tidak valid, 429 batas pemakaian tercapai, 502 layanan AI gagal.

## 15. Spesifikasi AI

### 15.1 Skema output

```json
{
  "is_receipt": true,
  "merchant": "Indomaret",
  "date": "2026-11-28",
  "items": [
    { "name": "Aqua 600ml", "qty": 2, "unit_price": 4000, "subtotal": 8000 }
  ],
  "subtotal": 8000,
  "tax": 0,
  "service_charge": 0,
  "discount": 0,
  "total": 8000,
  "category": "Makanan & Minuman",
  "confidence": 0.9,
  "notes": "Bagian bawah struk agak pudar"
}
```

### 15.2 Prinsip prompt

- Peran: pengekstrak data struk belanja Indonesia.
- Balas hanya JSON valid sesuai skema, tanpa teks tambahan.
- Titik adalah pemisah ribuan, koma adalah desimal. "12.500" berarti 12500.
- Jika field tidak terbaca atau ragu, isi `null`, jangan menebak.
- Jika gambar bukan struk, kembalikan `is_receipt: false`.
- Kategori harus salah satu dari daftar tetap.
- Sertakan 2-3 contoh few-shot (Indomaret, Alfamart, warung/restoran) dan perbarui dari koreksi pengguna di fase lanjutan.

### 15.3 Pipeline pemrosesan

1. **Pra-proses:** kompres, rotasi otomatis berdasarkan EXIF.
2. **Panggil model** (Flash/Flash-Lite) dengan mode keluaran JSON.
3. **Parse + validasi skema** (Zod).
4. **Normalisasi angka** dan tanggal.
5. **Validasi bisnis** (total cocok, tanggal wajar).
6. **Eskalasi (opsional):** jika validasi gagal atau confidence di bawah 0,6, ulangi dengan model yang lebih besar satu kali.
7. **Fallback:** jika 429 atau error layanan, gunakan OCR + parser aturan atau input manual.

### 15.4 Kontrol biaya dan keamanan

- Batas scan per pengguna per hari (misalnya 10) dan batas global harian.
- Batas ukuran dan dimensi gambar.
- Cache berdasarkan hash gambar agar gambar yang sama tidak diproses ulang.
- API key hanya di environment variable server.
- Anggap teks pada gambar sebagai data, bukan instruksi (mitigasi prompt injection dari tulisan di struk). Output selalu divalidasi dan tidak pernah dieksekusi.

## 16. Evaluasi Akurasi

**Dataset uji:** 30-50 struk dari berbagai sumber (Indomaret, Alfamart, supermarket, restoran, warung, struk miring/pudar). Gunakan struk tanpa data pribadi.

**Ground truth:** label manual berupa JSON yang benar untuk tiap struk, disimpan di folder `eval/dataset`.

**Metrik per field:**

| Field | Cara ukur |
| --- | --- |
| Merchant | Kecocokan nama setelah normalisasi |
| Tanggal | Exact match |
| Total | Exact match (Rupiah) |
| Item | Precision/recall nama + kecocokan harga |
| Kategori | Exact match |
| Validasi | Persentase hasil yang lolos cek total |

**Eksperimen yang dibandingkan:** model Flash-Lite vs Flash, dengan/tanpa few-shot, dengan/tanpa eskalasi, serta OCR + aturan sebagai pembanding. Hasil ditulis dalam tabel di README, lengkap dengan perkiraan biaya dan latensi per struk.

**Target:** akurasi total minimal 90%, merchant minimal 90%, tanggal minimal 90%, item di atas 80%.

## 17. Metrik Keberhasilan

**Metrik produk (untuk demo/uji coba teman):**

- Persentase scan yang disimpan tanpa edit total.
- Rata-rata jumlah koreksi per struk.
- Waktu dari upload sampai simpan.
- Persentase scan gagal (error, buram, kuota).

**Metrik portofolio:**

- Demo publik berjalan stabil dan bisa dicoba dalam 2 menit.
- README lengkap, laporan evaluasi tersedia, video demo di bawah 2 menit.
- Repo bersih: commit rapi, tes dasar, CI lulus.

## 18. Keamanan dan Privasi

- Hanya pemilik data yang dapat membaca/mengubah struknya (row-level security atau pengecekan `user_id` di setiap query).
- Gambar disimpan privat, diakses lewat signed URL berumur pendek.
- Validasi tipe dan ukuran file di server, bukan hanya di klien.
- Sanitasi seluruh teks hasil AI sebelum ditampilkan.
- Jangan menyimpan data kartu atau nomor sensitif. Sarankan pengguna menutup nomor kartu pada struk.
- Pada free tier penyedia AI, data dapat dipakai untuk perbaikan produk. Informasikan ini secara jelas di UI dan kebijakan privasi, dan gunakan struk non-sensitif untuk demo.
- Hapus akun menghapus seluruh data dan gambar.

## 19. Rencana Pengujian

- **Unit:** parser angka Rupiah ("12.500", "1.250.000", "12.500,50"), validator total, normalisasi tanggal.
- **Integrasi:** alur scan sampai confirm dengan AI di-mock.
- **Kontrak:** skema Zod menolak output AI yang rusak.
- **E2E (opsional):** login, scan contoh, konfirmasi, cek dashboard.
- **Manual:** uji di HP Android dan iOS, jaringan lambat, foto gelap/miring.

## 20. Rencana Rilis dan Timeline

| Minggu | Fokus | Hasil |
| --- | --- | --- |
| 1 | Setup repo, Next.js + database, auth, upload + kompresi, ekstraksi dasar dengan Gemini | Scan menghasilkan JSON tervalidasi |
| 2 | Halaman konfirmasi, validasi bisnis, simpan ke database, daftar dan detail, rate limit | MVP lengkap end-to-end |
| 3 | Dashboard, export CSV, struk contoh, skrip evaluasi, fallback OCR (opsional), deploy, README, video demo | Rilis portofolio |
| 4 (opsional) | Feedback loop, deteksi duplikat, split bill, PWA | Nilai plus |

**Definition of Done v1:** seluruh FR MVP selesai, deploy publik berjalan, laporan akurasi tersedia, README dan video demo selesai, tidak ada API key di repo.

## 21. Risiko dan Mitigasi

| Risiko | Dampak | Mitigasi |
| --- | --- | --- |
| Kuota gratis habis saat demo | Fitur utama tidak jalan | Rate limit, cache, struk contoh siap pakai, fallback OCR |
| Akurasi rendah pada struk pudar | Pengalaman buruk | Halaman konfirmasi, pesan foto kurang jelas, eskalasi ke model lebih besar |
| Model/nama API berubah atau dihentikan | Aplikasi rusak | Abstraksikan penyedia AI di satu modul, simpan nama model di konfigurasi |
| Kebocoran data struk | Reputasi dan privasi | Storage privat, signed URL, hapus data, peringatan privasi |
| Prompt injection lewat teks di struk | Output tidak terduga | Validasi skema ketat, tidak mengeksekusi output, kategori dari daftar tetap |
| Scope creep | Proyek tidak selesai | Pegang MVP, fitur plus hanya setelah rilis |
| Database free tier tertidur | Respons pertama lambat | Tampilkan loading state, catat di README |

## 22. Struktur Repositori yang Disarankan

```
receipt-ai/
  app/                 # halaman dan route handler (Next.js)
  components/          # komponen UI
  lib/
    ai/                # klien AI, prompt, skema, fallback
    parsers/           # normalisasi Rupiah dan tanggal
    validators/        # aturan bisnis
    db/                # query dan migrasi
  eval/
    dataset/           # gambar uji + ground truth JSON
    run-eval.ts        # skrip penghitung akurasi
    results.md         # tabel hasil
  tests/
  README.md
  .env.example
```

## 23. Daftar Isi README yang Disarankan

1. Demo (tautan, GIF, video singkat) dan akun demo.
2. Fitur utama dan tangkapan layar.
3. Arsitektur dan tech stack beserta alasannya.
4. Cara menjalankan secara lokal.
5. Hasil evaluasi akurasi (tabel) dan metodologinya.
6. Tantangan teknis: format angka Indonesia, struk pudar, biaya API, privasi.
7. Keputusan desain dan trade-off.
8. Keterbatasan dan rencana pengembangan.

## 24. Pertanyaan Terbuka

- Auth: memakai Supabase Auth atau NextAuth?
- Backend tetap di Next.js atau dipisah ke FastAPI (agar fallback PaddleOCR mudah dijalankan)?
- Berapa batas scan harian per pengguna dan global yang aman untuk free tier?
- Apakah fitur split bill dan deteksi duplikat dikerjakan di v1 atau ditunda?
- Apakah akan menambah bahasa antarmuka Inggris selain Indonesia?

## 25. Catatan Penting

Batas gratis, nama model, dan harga layanan (Gemini, Supabase, Vercel, dan lainnya) sering berubah. Periksa halaman dokumentasi resmi masing-masing sebelum mulai membangun dan sebelum mempublikasikan demo.
