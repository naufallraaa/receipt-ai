"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

interface DeleteReceiptButtonProps {
  receiptId: string;
  merchantName: string | null;
}

export function DeleteReceiptButton({
  receiptId,
  merchantName,
}: DeleteReceiptButtonProps) {
  const router = useRouter();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    confirmBtnRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !deleting) {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, deleting]);

  async function handleDelete() {
    if (deleting) {
      return;
    }
    setErrorMessage(null);
    setDeleting(true);

    try {
      const response = await fetch(`/api/receipts/${receiptId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const body = (await response.json()) as {
          error?: { message?: string };
        };
        setErrorMessage(
          body.error?.message ?? "Gagal menghapus struk. Silakan coba lagi."
        );
        setDeleting(false);
        return;
      }

      router.push("/receipts?deleted=1");
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat menghapus struk.");
      setDeleting(false);
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setErrorMessage(null);
          setOpen(true);
        }}
        className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-danger-border bg-surface px-4 py-2 text-sm font-medium text-danger-text transition-colors duration-150 hover:bg-danger-bg"
      >
        Hapus Struk
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4"
          onClick={(event) => {
            if (event.target === event.currentTarget && !deleting) {
              setOpen(false);
              triggerRef.current?.focus();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="w-full max-w-sm rounded-[10px] border border-hairline bg-surface p-6"
          >
            <h2 id={titleId} className="text-base font-semibold text-ink">
              Hapus catatan struk ini?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Data struk{" "}
              <span className="font-medium text-ink">
                {merchantName ?? "ini"}
              </span>{" "}
              beserta foto aslinya di penyimpanan akan dihapus permanen.
            </p>

            {errorMessage ? (
              <p
                role="alert"
                className="mt-3 rounded-[6px] border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger-text"
              >
                {errorMessage}
              </p>
            ) : null}

            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-subtle disabled:opacity-60"
              >
                Batal
              </button>
              <button
                ref={confirmBtnRef}
                type="button"
                disabled={deleting}
                onClick={() => {
                  void handleDelete();
                }}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] bg-danger-border px-4 py-2 text-sm font-medium text-white hover:bg-danger-text disabled:opacity-60"
              >
                {deleting ? "Menghapus..." : "Ya, Hapus"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
