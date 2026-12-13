# Dokumentasi Prompt & Evaluasi — ReceiptAI

Dokumen ini mencatat desain prompt ekstraksi struk di [services/ai/app/services/prompt.py](../services/ai/app/services/prompt.py) serta riwayat perubahan prompt beserta dampaknya terhadap akurasi evaluasi (`pnpm eval`).

## 1. Struktur Prompt Aktif (v1.0)

Prompt dibagi menjadi dua bagian agar skrip evaluasi (`eval/run-eval.ts`) dapat membandingkan performa **zero-shot** vs **few-shot** secara terkontrol:

1. **`SYSTEM_PROMPT_BASE` (Aturan Inti & Keamanan):**
   - **Anti-Prompt-Injection:** Memerintahkan model memperlakukan seluruh teks di dalam gambar murni sebagai data struk mentah, bukan instruksi.
   - **Konvensi Angka Indonesia:** Titik (`.`) = pemisah ribuan, koma (`,`) = desimal; seluruh harga wajib bilangan bulat Rupiah (`integer`), bukan float.
   - **Format Tanggal ISO:** Wajib `YYYY-MM-DD`, atau `null` bila tanggal tidak terbaca/terlipat.
   - **Anti-Halusinasi (`null` saat ragu):** Dilarang menebak merchant, tanggal, harga, total, atau kategori yang buram/terpotong; wajib isi `null` dan jelaskan singkat di `notes`.
   - **Deteksi Non-Struk:** Jika gambar bukan struk belanja, wajib kembalikan `is_receipt: false` dan `items: []`.
   - **Kategori Tetap (9 Enum):** `Makanan & Minuman`, `Belanja Harian`, `Transportasi`, `Kesehatan`, `Hiburan`, `Tagihan & Utilitas`, `Pendidikan`, `Belanja Online/Fashion`, `Lainnya`.

2. **`FEW_SHOT_EXAMPLES` (3 Contoh Struk Indonesia):**
   - **Contoh 1 (Minimarket + Diskon):** Indomaret dengan `2 x 4.000`, diskon member `(1.500)`, kategori `Belanja Harian`.
   - **Contoh 2 (Restoran/Kafe + Service & PB1):** Kedai kopi dengan `SERVICE 5%`, `PB1 10%`, dan `GRAND TOTAL`, kategori `Makanan & Minuman`.
   - **Contoh 3 (Warung Pudar):** Tanggal buram -> `date: null`, `confidence: 0.72`, catatan di `notes`.

3. **Prompt Retry (`RETRY_CORRECTION_PROMPT`):**
   - Dipakai maksimal 1 kali bila keluaran pertama gagal `json.loads()` atau gagal validasi skema Pydantic `ReceiptExtraction`.

## 2. Parameter Inferensi

- `response_mime_type = "application/json"` + `response_schema = ReceiptExtraction`
- `temperature = 0.1` (mengutamakan determinisme pembacaan angka dibanding kreativitas)
- Model utama: `GEMINI_MODEL` (default `gemini-3.5-flash-lite`)
- Model eskalasi: `GEMINI_ESCALATION_MODEL` (default `gemini-3.5-flash`)

## 3. Aturan Perubahan Prompt

Sesuai [AGENTS.md](../AGENTS.md) bagian 6:

1. Setiap perubahan pada `SYSTEM_PROMPT_BASE`, `FEW_SHOT_EXAMPLES`, atau `RETRY_CORRECTION_PROMPT` wajib diuji dengan `pnpm eval` terhadap dataset di `eval/dataset/`.
2. Catat versi, ringkasan perubahan, dan perubahan metrik (Merchant, Tanggal, Total, Item F1, Validasi Total, Latensi) pada tabel riwayat di bawah dan di [eval/results.md](../eval/results.md).
3. Jangan pernah memasukkan teks struk asli yang mengandung data pribadi ke dalam contoh few-shot.

## 4. Riwayat Versi Prompt

| Versi | Tanggal | Perubahan | Dampak Akurasi (`pnpm eval`) |
| --- | --- | --- | --- |
| `v1.0` | 2026-12-02 | Baseline prompt sistem anti-prompt-injection + aturan angka Rupiah Indonesia + 3 contoh few-shot (minimarket, kafe pajak/service, warung buram) + retry correction prompt | Menunggu eksekusi benchmark live terhadap dataset 30-50 struk asli di `eval/dataset/` |
| `v1.0.1` | 2026-12-13 | Pemisahan `SYSTEM_PROMPT_BASE` dan `FEW_SHOT_EXAMPLES` lewat `get_system_prompt(use_few_shot)` untuk mendukung eksperimen zero-shot vs few-shot di `eval/run-eval.ts` (teks prompt aktif tetap identik dengan `v1.0`) | Tidak mengubah isi prompt default (`use_few_shot=True`) |
