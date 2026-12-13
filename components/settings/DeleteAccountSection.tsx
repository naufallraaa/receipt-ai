"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

interface DeleteAccountSectionProps {
  userEmail: string;
  isDemoAccount: boolean;
}

export function DeleteAccountSection({
  userEmail,
  isDemoAccount,
}: DeleteAccountSectionProps) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmationText, setConfirmationText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const triggerButtonRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!modalOpen) {
      return;
    }

    inputRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isDeleting) {
        setModalOpen(false);
        setConfirmationText("");
        setErrorMessage(null);
        triggerButtonRef.current?.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [modalOpen, isDeleting]);

  function handleCloseModal() {
    if (isDeleting) {
      return;
    }
    setModalOpen(false);
    setConfirmationText("");
    setErrorMessage(null);
    triggerButtonRef.current?.focus();
  }

  async function handleConfirmDelete(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (confirmationText.trim() !== "HAPUS") {
      setErrorMessage('Ketik "HAPUS" dengan huruf kapital untuk melanjutkan.');
      return;
    }

    setIsDeleting(true);
    try {
      const response = await fetch("/api/account", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ confirmation: "HAPUS" }),
      });

      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;

      if (!response.ok) {
        setErrorMessage(
          payload?.error?.message ?? "Gagal menghapus akun. Coba lagi."
        );
        setIsDeleting(false);
        return;
      }

      router.replace("/login?deleted=1");
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat menghapus akun. Coba lagi.");
      setIsDeleting(false);
    }
  }

  return (
    <section
      aria-labelledby="delete-account-heading"
      className="rounded-[10px] border border-danger-text/30 bg-surface p-6"
    >
      <h2
        id="delete-account-heading"
        className="text-base font-semibold text-danger-text"
      >
        Hapus Akun Permanen
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Menghapus akun akan menghapus permanen seluruh catatan pengeluaran, draf
        struk, riwayat kuota, dan semua foto struk milik{" "}
        <span className="font-mono text-ink">{userEmail}</span> dari
        penyimpanan. Tindakan ini tidak dapat dibatalkan.
      </p>

      {isDemoAccount ? (
        <p className="mt-4 rounded-[6px] border border-hairline bg-subtle px-4 py-3 text-xs text-muted">
          Anda sedang masuk menggunakan akun demo bersama. Penghapusan akun
          dinonaktifkan agar akun ini tetap bisa digunakan penguji lain.
        </p>
      ) : (
        <div className="mt-5">
          <button
            ref={triggerButtonRef}
            type="button"
            onClick={() => {
              setErrorMessage(null);
              setConfirmationText("");
              setModalOpen(true);
            }}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] bg-[#B91C1C] px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#991B1B]"
          >
            Hapus Akun & Seluruh Data
          </button>
        </div>
      )}

      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-modal-title"
        >
          <div className="w-full max-w-md rounded-[10px] border border-hairline bg-surface p-6 shadow-lg">
            <h3
              id="delete-account-modal-title"
              className="text-base font-semibold text-ink"
            >
              Konfirmasi Penghapusan Akun
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Seluruh struk dan foto di penyimpanan untuk{" "}
              <span className="font-mono text-ink">{userEmail}</span> akan
              dihapus permanen. Ketik{" "}
              <span className="font-mono font-semibold text-ink">HAPUS</span> di
              bawah untuk melanjutkan.
            </p>

            {errorMessage ? (
              <div
                role="alert"
                className="mt-4 rounded-[6px] border border-danger-text/30 bg-danger-bg px-3.5 py-2.5 text-sm text-danger-text"
              >
                {errorMessage}
              </div>
            ) : null}

            <form onSubmit={handleConfirmDelete} className="mt-4 space-y-4">
              <div className="space-y-1">
                <label
                  htmlFor="delete-account-confirm-input"
                  className="block text-[13px] font-medium text-muted"
                >
                  Ketik HAPUS
                </label>
                <input
                  ref={inputRef}
                  id="delete-account-confirm-input"
                  type="text"
                  autoComplete="off"
                  value={confirmationText}
                  onChange={(e) => setConfirmationText(e.target.value)}
                  disabled={isDeleting}
                  placeholder="HAPUS"
                  className="min-h-[44px] w-full rounded-[6px] border border-control bg-surface px-3 py-2 font-mono text-base text-ink sm:text-sm"
                />
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={isDeleting}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isDeleting || confirmationText.trim() !== "HAPUS"}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] bg-[#B91C1C] px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#991B1B] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isDeleting ? "Menghapus akun..." : "Ya, Hapus Permanen"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </section>
  );
}
