# Hasil Evaluasi Akurasi ReceiptAI

Dokumen ini mencatat hasil benchmark ekstraksi struk dari skrip `eval/run-eval.ts` terhadap dataset bersih (tanpa data pribadi) di `eval/dataset/`.

## Target Akurasi (PRD §16)

| Metrik | Target v1 | Cara Ukur |
| --- | --- | --- |
| Merchant | >= 90% | Exact match setelah normalisasi huruf kecil, spasi, dan tanda baca |
| Tanggal | >= 90% | Exact match ISO `YYYY-MM-DD` (atau `null` bila memang tidak terbaca) |
| Total | >= 90% | Exact match integer Rupiah |
| Item (F1) | > 80% | Precision/recall nama item + kecocokan subtotal |
| Validasi Total | Tertinggi mungkin | Persentase hasil tanpa warning `TOTAL_MISMATCH` |

## Status Benchmark Live

Belum ada angka benchmark live yang dicatat karena dataset 30-50 foto struk asli tanpa PII dan `GEMINI_API_KEY` belum dijalankan. Jangan isi tabel ini dengan angka perkiraan; jalankan perintah berikut setelah dataset siap:

```bash
AI_SERVICE_URL=http://localhost:8000 \
INTERNAL_SERVICE_KEY=<shared-secret> \
pnpm eval -- --all-profiles --write-results
```

## Profil Eksperimen yang Dibandingkan

| Profil | Model Utama | Few-shot | Eskalasi (maks 1x) | Tujuan |
| --- | --- | --- | --- | --- |
| `flash-lite-zero-shot` | `gemini-2.5-flash-lite` | Tidak | Tidak | Baseline paling hemat tanpa contoh |
| `flash-lite-few-shot` | `gemini-2.5-flash-lite` | Ya (3 contoh ID) | Tidak | Mengukur dampak few-shot Rupiah & pajak Indonesia |
| `flash-lite-escalated` | `gemini-2.5-flash-lite` -> `gemini-2.5-flash` | Ya | Ya | Mengukur peningkatan akurasi dari eskalasi bersyarat |
| `flash-few-shot` | `gemini-2.5-flash` | Ya | Tidak | Referensi batas atas kualitas model lebih besar |
