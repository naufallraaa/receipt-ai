# Panduan Deploy Publik ReceiptAI (Hugging Face Spaces + Vercel + Supabase)

Arsitektur produksi ReceiptAI terdiri dari 3 komponen gratis:

1. **Supabase** (PostgreSQL + RLS + Auth + Private Storage) - sudah aktif.
2. **Hugging Face Spaces (Docker SDK)** - menjalankan FastAPI AI Worker (`services/ai/`).
3. **Vercel (Hobby Free)** - menjalankan Next.js App Router + BFF.

---

## Langkah 1: Deploy FastAPI AI Worker ke Hugging Face Spaces

1. Masuk ke [huggingface.co/spaces](https://huggingface.co/spaces) -> klik **New Space**.
2. Isi formulir Space:
   - **Space name:** misalnya `receipt-ai-worker`
   - **SDK:** pilih **Docker** (template **Blank**)
   - **Hardware:** **CPU basic (free - 2 vCPU, 16 GB RAM)**
   - **Visibility:**
     - **Public** (paling simpel - endpoint `/internal/v1/extract` tetap terkunci `401` oleh `X-Internal-API-Key`, hanya `/` dan `/health` yang terbuka), **atau**
     - **Private** (perlu membuat HF Access Token `Read` di [huggingface.co/settings/tokens](https://huggingface.co/settings/tokens) lalu memasangnya di `AI_SERVICE_BEARER_TOKEN` pada Vercel).
3. Sinkronkan isi folder `services/ai/` ke Space HF kamu. Pilih salah satu dari dua cara:
   - **Cara A (Otomatis via GitHub Actions - direkomendasikan):**
     1. Buat **HF Access Token** dengan izin `Write` di [huggingface.co/settings/tokens](https://huggingface.co/settings/tokens).
     2. Buka repo GitHub kamu -> **Settings** -> **Secrets and variables** -> **Actions** -> tambah 2 **Repository secrets**:
        - `HF_TOKEN` = HF Access Token (`Write`) tadi
        - `HF_SPACE_REPO` = `<USERNAME_HF>/receipt-ai-worker`
     3. Setiap kamu push ke `main` yang mengubah `services/ai/**` (atau klik **Run workflow** di tab Actions -> *Deploy AI Worker to Hugging Face Spaces*), folder `services/ai/` otomatis ter-upload bersih tanpa `.env` atau cache.
   - **Cara B (Manual via `git subtree`):**
     ```bash
     git remote add hf https://huggingface.co/spaces/<USERNAME_HF>/receipt-ai-worker
     git subtree push --prefix services/ai hf main
     ```
     *(Jika diminta password saat `git push`, masukkan **HF Access Token** `Write`, bukan password login.)*
4. Di halaman Hugging Face Space -> buka tab **Settings** -> bagian **Variables and secrets**, lalu tambahkan:
   - **New secret:**
     - `GEMINI_API_KEY` = API key Google AI Studio kamu
     - `INTERNAL_SERVICE_KEY` = string acak panjang (salin nilai yang sama persis untuk Vercel nanti)
   - **New variable:**
     - `GEMINI_MODEL` = `gemini-3.5-flash-lite`
     - `GEMINI_ESCALATION_MODEL` = `gemini-3.5-flash`
     - `ENVIRONMENT` = `production`
5. Tunggu build selesai hingga status berubah menjadi **Running** (hijau).
6. Cek endpoint health publik (untuk Space Public):
   `https://<USERNAME_HF>-receipt-ai-worker.hf.space/health`
   Pastikan mengembalikan `{"status":"ok","service":"receipt-ai-worker",...}`.

---

## Langkah 2: Deploy Next.js ke Vercel

1. Pastikan seluruh commit terbaru sudah di-push ke repo GitHub kamu.
2. Buka [vercel.com/new](https://vercel.com/new) -> impor repo GitHub `receipt-ai`.
3. Biarkan preset default **Next.js** (Root Directory `.`, Install `pnpm install`, Build `pnpm build`).
4. Sebelum klik **Deploy**, isi **Environment Variables** di Vercel:
   - `AI_SERVICE_URL` = `https://<USERNAME_HF>-receipt-ai-worker.hf.space` *(tanpa garis miring di akhir)*
   - `INTERNAL_SERVICE_KEY` = nilai yang **sama persis** dengan secret di Hugging Face Space
   - `AI_SERVICE_BEARER_TOKEN` = *(isi hanya jika HF Space kamu **Private**, kosongkan jika Public)*
   - `AI_EXTRACT_TIMEOUT_MS` = `45000`
   - `NEXT_PUBLIC_SUPABASE_URL` = URL project Supabase kamu
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = Publishable / Anon key Supabase
   - `SUPABASE_SERVICE_ROLE_KEY` = Service Role key Supabase (server-only)
   - `DAILY_SCAN_LIMIT_PER_USER` = `10`
   - `DAILY_SCAN_LIMIT_GLOBAL` = `200`
   - *(Opsional akun demo)* `DEMO_ACCOUNT_EMAIL` & `DEMO_ACCOUNT_PASSWORD`
5. Klik **Deploy** dan catat URL produksi Vercel kamu, misalnya `https://receipt-ai-xxxx.vercel.app`.

---

## Langkah 3: Update URL Auth di Supabase & Google Cloud

Agar login email maupun Google OAuth berjalan di domain produksi Vercel:

1. **Supabase Dashboard** -> **Authentication** -> **URL Configuration**:
   - **Site URL:** ganti ke `https://<DOMAIN_VERCEL_KAMU>`
   - **Redirect URLs:** tambahkan:
     - `https://<DOMAIN_VERCEL_KAMU>/auth/callback`
     - (tetap pertahankan `http://localhost:3001/auth/callback` untuk dev lokal)
2. **Google Cloud Console** -> **APIs & Services** -> **Credentials** -> OAuth 2.0 Client ID kamu:
   - **Authorized JavaScript origins:** tambahkan `https://<DOMAIN_VERCEL_KAMU>`
   - **Authorized redirect URIs:** pastikan tetap berisi `https://<PROJECT_REF>.supabase.co/auth/v1/callback` (sudah kamu pasang sebelumnya).

---

## Langkah 4 (Opsional): Isi Data Akun Demo

Jika kamu mengaktifkan tombol "Masuk Akun Demo" (`DEMO_ACCOUNT_EMAIL` & `DEMO_ACCOUNT_PASSWORD` sudah terisi di `.env.local` dan Vercel), jalankan skrip idempotent ini sekali dari lokal:

```bash
node --env-file=.env.local scripts/seed-demo.ts
```

Skrip ini akan membuat akun demo (jika belum ada) dan mengisi 6 struk contoh realistis lintas kategori & bulan beserta gambar placeholder privat sehingga dashboard dan fitur AI Feedback Loop langsung terlihat hidup.

---

## Langkah 5: Audit Sebelum Publikasi

1. Cek riwayat git memastikan tidak ada API key yang pernah ter-commit:
   ```bash
   git log -p | grep -iE "AIza|service_role|INTERNAL_SERVICE_KEY=" || echo "Bersih"
   ```
2. Uji langsung di HP (Android / iOS) via URL Vercel:
   - Login Google / akun demo
   - Foto struk -> konfirmasi -> cek Dashboard & Split Bill
   - Coba "Tambahkan ke Layar Utama" (PWA)
