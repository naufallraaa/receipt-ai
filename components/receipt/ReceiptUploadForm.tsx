"use client";

import { useEffect, useRef, useState } from "react";
import {
  prepareReceiptUpload,
  type PreparedReceiptUpload,
} from "@/lib/upload/compress";

interface UploadSuccessPayload {
  status: string;
  imagePath: string;
  signedUrl: string;
  mimeType: string;
  sizeBytes: number;
  imageHash: string;
  message: string;
}

interface UploadErrorPayload {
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
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [prepared, setPrepared] = useState<PreparedReceiptUpload | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [stage, setStage] = useState<
    "idle" | "compressing" | "ready" | "uploading" | "uploaded"
  >("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [uploadResult, setUploadResult] = useState<UploadSuccessPayload | null>(
    null
  );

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
    setUploadResult(null);
    setErrorMessage(null);
    setStage("idle");
    resetInputs();
  }

  async function handleFileSelected(file: File | undefined) {
    if (!file) {
      return;
    }

    setErrorMessage(null);
    setUploadResult(null);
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
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Gagal membaca berkas gambar. Coba pilih foto lain."
      );
    }
  }

  async function handleSubmitUpload() {
    if (!prepared || stage === "uploading") {
      return;
    }

    setErrorMessage(null);
    setStage("uploading");

    try {
      const formData = new FormData();
      formData.append("file", prepared.file);

      const response = await fetch("/api/receipts/scan", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json()) as
        UploadSuccessPayload | UploadErrorPayload;

      if (!response.ok) {
        const apiMessage =
          "error" in payload ? payload.error?.message : undefined;
        setStage("ready");
        setErrorMessage(
          apiMessage ?? "Gagal mengunggah foto struk. Silakan coba lagi."
        );
        return;
      }

      setUploadResult(payload as UploadSuccessPayload);
      setStage("uploaded");
    } catch {
      // Keep prepared file and preview intact so user can retry immediately
      setStage("ready");
      setErrorMessage(
        "Koneksi terputus saat mengunggah. Foto Anda masih tersimpan di pratinjau, silakan coba kirim ulang."
      );
    }
  }

  const isBusy = stage === "compressing" || stage === "uploading";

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
          <p className="font-medium">Upload belum berhasil</p>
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
              Mengompres foto struk agar lebih cepat diunggah...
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

      {prepared && (stage === "ready" || stage === "uploading") ? (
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

          {stage === "uploading" ? (
            <div
              role="status"
              className="mt-4 rounded-[6px] border border-hairline bg-subtle px-4 py-3 text-sm text-ink"
            >
              Mengunggah foto ke penyimpanan privat...
            </div>
          ) : null}

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                void handleSubmitUpload();
              }}
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center rounded-[6px] bg-money px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {stage === "uploading"
                ? "Mengunggah foto..."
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

      {uploadResult && stage === "uploaded" ? (
        <section
          role="status"
          className="rounded-[10px] border border-money bg-surface p-5 sm:p-6"
        >
          <div className="rounded-[6px] bg-money-tint px-4 py-3 text-sm text-[#14532D]">
            <p className="font-semibold">Foto struk tersimpan aman</p>
            <p className="mt-0.5">{uploadResult.message}</p>
          </div>

          <dl className="mt-4 space-y-2 border-t border-hairline pt-4 text-xs sm:text-sm">
            <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
              <dt className="text-muted">Format Terverifikasi</dt>
              <dd className="font-mono text-ink">{uploadResult.mimeType}</dd>
            </div>
            <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
              <dt className="text-muted">Ukuran Tersimpan</dt>
              <dd className="font-mono text-ink tabular-nums">
                {formatBytes(uploadResult.sizeBytes)}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
              <dt className="text-muted">Path Penyimpanan</dt>
              <dd className="truncate font-mono text-ink">
                {uploadResult.imagePath}
              </dd>
            </div>
          </dl>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <a
              href={uploadResult.signedUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
            >
              Buka Tautan Sementara
            </a>
            <button
              type="button"
              onClick={handleRetake}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] bg-money px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
            >
              Scan Foto Lain
            </button>
          </div>
        </section>
      ) : null}

      <p className="text-xs leading-relaxed text-muted">
        Catatan privasi: foto disimpan di bucket privat dengan tautan sementara.
        Tutup atau samarkan nomor kartu maupun informasi sensitif sebelum
        memotret struk.
      </p>
    </div>
  );
}
