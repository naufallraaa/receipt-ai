"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function subscribeDisplayMode(callback: () => void): () => void {
  const mediaQuery = window.matchMedia("(display-mode: standalone)");
  mediaQuery.addEventListener("change", callback);
  return () => mediaQuery.removeEventListener("change", callback);
}

function getStandaloneSnapshot(): boolean {
  const mediaMatches = window.matchMedia("(display-mode: standalone)").matches;
  const isIosStandalone =
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
    true;
  return mediaMatches || isIosStandalone;
}

function getServerStandaloneSnapshot(): boolean {
  return false;
}

export function InstallAppCard() {
  const isStandalone = useSyncExternalStore(
    subscribeDisplayMode,
    getStandaloneSnapshot,
    getServerStandaloneSnapshot
  );
  const [installEvent, setInstallEvent] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installedNow, setInstalledNow] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    function handleBeforeInstall(event: Event) {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    }

    function handleAppInstalled() {
      setInstalledNow(true);
      setInstallEvent(null);
      setStatusMessage("ReceiptAI berhasil dipasang ke layar utama.");
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  async function handleInstallClick() {
    if (!installEvent) {
      return;
    }
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === "accepted") {
      setInstallEvent(null);
    }
  }

  const isInstalled = isStandalone || installedNow;

  return (
    <section
      aria-labelledby="install-app-heading"
      className="rounded-[10px] border border-hairline bg-surface p-6"
    >
      <h2 id="install-app-heading" className="text-base font-semibold text-ink">
        Pasang di Layar Utama (PWA)
      </h2>

      {isInstalled ? (
        <p className="mt-2 text-sm text-muted">
          ReceiptAI sudah berjalan sebagai aplikasi terpasang di perangkat ini.
        </p>
      ) : installEvent ? (
        <div className="mt-2 space-y-4">
          <p className="text-sm leading-relaxed text-muted">
            Pasang ReceiptAI di layar utama HP atau desktop agar lebih cepat
            membuka kamera dan mencatat struk belanja.
          </p>
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="inline-flex h-11 cursor-pointer items-center justify-center rounded-[6px] bg-money px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
          >
            Pasang Aplikasi
          </button>
        </div>
      ) : (
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Untuk memasang di HP: pada Android (Chrome) pilih menu browser lalu{" "}
          <span className="font-medium text-ink">Tambahkan ke layar utama</span>
          ; pada iPhone (Safari) tekan tombol{" "}
          <span className="font-medium text-ink">Bagikan</span> lalu pilih{" "}
          <span className="font-medium text-ink">Tambah ke Layar Utama</span>.
        </p>
      )}

      {statusMessage ? (
        <p role="status" className="mt-3 text-xs font-medium text-[#14532D]">
          {statusMessage}
        </p>
      ) : null}
    </section>
  );
}
