# Dataset Evaluasi ReceiptAI

Folder ini menyimpan pasangan **gambar struk uji** (JPEG/PNG/WEBP/HEIC) dan **ground truth JSON** untuk mengukur akurasi ekstraksi AI (`pnpm eval`).

## Aturan Privasi Wajib (Sebelum Menambahkan Struk Asli)

1. **Jangan pernah commit foto struk yang berisi data pribadi.**
2. Tutup atau potong informasi sensitif sebelum disimpan ke folder ini:
   - Nomor kartu debit/kredit, nomor rekening, atau 4 digit terakhir kartu.
   - Nama lengkap pelanggan, nomor HP, alamat rumah, atau nomor member pribadi.
   - QR/barcode pembayaran yang terhubung ke akun pribadi.
3. Idealnya kumpulkan **30-50 struk** beragam: minimarket (Indomaret/Alfamart), supermarket, restoran/kafe (dengan pajak PB1 & service charge), warung makan, serta 5-10 struk menantang (pudar, terlipat, pencahayaan redup).

## Format Ground Truth JSON

Setiap struk memiliki 1 file `.json` mengikuti `GroundTruthReceiptSchema` di `eval/metrics.ts`:

```json
{
  "id": "struk-01-indomaret",
  "image_file": "./struk-01-indomaret.jpg",
  "is_receipt": true,
  "merchant": "Indomaret Sudirman 42",
  "date": "2026-12-02",
  "items": [
    {
      "name": "Susu UHT Full Cream 1L",
      "qty": 2,
      "unit_price": 18500,
      "subtotal": 37000
    }
  ],
  "subtotal": 37000,
  "tax": 0,
  "service_charge": 0,
  "discount": 0,
  "total": 37000,
  "category": "Belanja Harian",
  "tags": ["minimarket", "bersih"]
}
```

## Cara Menjalankan Evaluasi

```bash
# 1. Validasi semua ground truth JSON & jalur file secara offline (tanpa API key)
pnpm eval -- --dry-run

# 2. Jalankan 1 profil ke FastAPI lokal (pastikan FastAPI sudah jalan dengan GEMINI_API_KEY)
AI_SERVICE_URL=http://localhost:8000 INTERNAL_SERVICE_KEY=secret pnpm eval -- --profile flash-lite-few-shot

# 3. Bandingkan semua profil dan tulis hasilnya ke eval/results.md
AI_SERVICE_URL=http://localhost:8000 INTERNAL_SERVICE_KEY=secret pnpm eval -- --all-profiles --write-results
```

> Catatan: 3 file `sample-0*.json` bawaan di folder ini merujuk ke aset contoh sintetis `.svg` di `public/demo/` untuk memverifikasi validasi skema `--dry-run`. Mode evaluasi live hanya memproses gambar raster (JPEG/PNG/WEBP/HEIC).
