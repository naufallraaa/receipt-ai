"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  prepareReceiptUpload,
  type PreparedReceiptUpload,
} from "@/lib/upload/compress";

interface ScanSuccessPayload {
  receiptId: string;
  status: "draft" | "confirmed";
  cached?: boolean;
  fallbackMode: "manual" | null;
  lowConfidence: boolean;
  signedUrl: string;
  message: string;
}

interface ScanErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ReceiptUploadForm() {
  const router = useRouter();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [prepared, setPrepared] = useState<PreparedReceiptUpload | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [stage, setStage] = useState<
    "idle" | "compressing" | "ready" | "processing"
  >("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorTitle, setErrorTitle] = useState<string>("Upload belum berhasil");

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  function resetInputs() {
    if (cameraInputRef.current) {
      cameraInputRef.current.value = "";
    }
    if (galleryInputRef.current) {
      galleryInputRef.current.value = "";
    }
  }

  function handleRetake() {
    setPreviewUrl(null);
    setPrepared(null);
    setErrorMessage(null);
    setStage("idle");
    resetInputs();
  }

  async function handleFileSelected(file: File | undefined) {
    if (!file) {
      return;
    }

    setErrorMessage(null);
    setStage("compressing");

    try {
      const nextPrepared = await prepareReceiptUpload(file);
      const nextPreviewUrl = nextPrepared.previewSupported
        ? URL.createObjectURL(nextPrepared.file)
        : null;

      setPrepared(nextPrepared);
      setPreviewUrl(nextPreviewUrl);
      setStage("ready");
    } catch (err) {
      setPrepared(null);
      setPreviewUrl(null);
      setStage("idle");
      resetInputs();
      setErrorTitle("Berkas tidak dapat diproses");
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Gagal membaca berkas gambar. Coba pilih foto lain."
      );
    }
  }

  async function handleSubmitScan() {
    if (!prepared || stage === "processing") {
      return;
    }

    setErrorMessage(null);
    setStage("processing");

    try {
      const formData = new FormData();
      formData.append("file", prepared.file);

      const response = await fetch("/api/receipts/scan", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json()) as
        ScanSuccessPayload | ScanErrorPayload;

      if (!response.ok) {
        const apiError = "error" in payload ? payload.error : undefined;
        setStage("ready");
        if (apiError?.code === "NOT_A_RECEIPT") {
          setErrorTitle("Foto bukan struk belanja");
        } else if (
          response.status === 429 ||
          apiError?.code === "RATE_LIMIT_EXCEEDED"
        ) {
          setErrorTitle("Batas scan harian tercapai");
        } else {
          setErrorTitle("Gagal memproses struk");
        }
        setErrorMessage(
          apiError?.message ??
            "Gagal memproses foto struk. Silakan coba kembali."
        );
        return;
      }

      const successPayload = payload as ScanSuccessPayload;
      if (successPayload.cached && successPayload.status === "confirmed") {
        router.push(`/receipts/${successPayload.receiptId}`);
      } else {
        router.push(`/receipts/${successPayload.receiptId}/confirm`);
      }
    } catch {
      // Preserve selected file and preview so user can retry without losing the photo
      setStage("ready");
      setErrorTitle("Koneksi terganggu");
      setErrorMessage(
        "Koneksi terputus saat memproses struk. Foto Anda masih tersimpan di pratinjau, silakan coba kirim ulang."
      );
    }
  }

  const isBusy = stage === "compressing" || stage === "processing";

  return (
    <div className="space-y-5">
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        aria-label="Ambil foto struk dari kamera"
        onChange={(event) => {
          void handleFileSelected(event.target.files?.[0]);
        }}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif"
        className="sr-only"
        aria-label="Pilih foto struk dari galeri"
        onChange={(event) => {
          void handleFileSelected(event.target.files?.[0]);
        }}
      />

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-[6px] border border-danger-border bg-danger-bg px-4 py-3 text-sm text-danger-text"
        >
          <p className="font-medium">{errorTitle}</p>
          <p className="mt-0.5">{errorMessage}</p>
        </div>
      ) : null}

      {stage === "idle" || stage === "compressing" ? (
        <section className="rounded-[10px] border border-hairline bg-surface p-6">
          <div className="space-y-2">
            <h2 className="text-base font-semibold text-ink">
              Pilih Foto Struk
            </h2>
            <p className="text-sm leading-relaxed text-muted">
              Format yang didukung: JPEG, PNG, WEBP, atau HEIC (maksimal 8 MB).
              Pastikan nama toko, daftar item, dan total harga terlihat utuh.
            </p>
          </div>

          {stage === "compressing" ? (
            <div
              role="status"
              className="mt-5 rounded-[6px] border border-hairline bg-subtle px-4 py-3 text-sm text-ink"
            >
              Mengompres foto struk agar lebih cepat diproses...
            </div>
          ) : null}

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[6px] bg-money px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4 shrink-0"
              >
                <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
                <circle cx="12" cy="13" r="3" />
              </svg>
              <span>Buka Kamera</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => galleryInputRef.current?.click()}
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
            >
              Pilih dari Galeri
            </button>
          </div>
        </section>
      ) : null}

      {prepared && (stage === "ready" || stage === "processing") ? (
        <section className="rounded-[10px] border border-hairline bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-hairline pb-3">
            <h2 className="text-base font-semibold text-ink">
              Pratinjau Foto Struk
            </h2>
            <span className="font-mono text-xs text-muted tabular-nums">
              {prepared.wasCompressed
                ? `${formatBytes(prepared.originalSize)} -> ${formatBytes(prepared.processedSize)}`
                : formatBytes(prepared.processedSize)}
            </span>
          </div>

          <div className="mt-4 overflow-hidden rounded-[6px] border border-hairline bg-subtle">
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- Local blob URL from compressed file
              <img
                src={previewUrl}
                alt="Pratinjau foto struk yang akan diproses"
                className="mx-auto max-h-[420px] w-full object-contain"
              />
            ) : (
              <div className="p-6 text-center text-sm text-muted">
                <p className="font-medium text-ink">{prepared.file.name}</p>
                <p className="mt-1">
                  Pratinjau berkas HEIC belum didukung di browser ini. Foto
                  tetap siap dikirim dan akan dikonversi di server.
                </p>
              </div>
            )}
          </div>

          {stage === "processing" ? (
            <div
              role="status"
              className="mt-4 rounded-[6px] border border-hairline bg-subtle px-4 py-3 text-sm text-ink"
            >
              Mengunggah foto dan membaca isi struk...
            </div>
          ) : null}

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                void handleSubmitScan();
              }}
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center rounded-[6px] bg-money px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {stage === "processing"
                ? "Membaca isi struk..."
                : errorMessage
                  ? "Coba Kirim Lagi"
                  : "Proses Struk"}
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={handleRetake}
              className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
            >
              Ambil Ulang
            </button>
          </div>
        </section>
      ) : null}

      <p className="text-xs leading-relaxed text-muted">
        Catatan privasi: foto disimpan di bucket privat dan dikirim ke penyedia
        AI untuk ekstraksi. Pada tier gratis, penyedia AI dapat menggunakan
        gambar untuk perbaikan layanan, sehingga disarankan menutup nomor kartu
        sensitif sebelum memotret.
      </p>
    </div>
  );
}
