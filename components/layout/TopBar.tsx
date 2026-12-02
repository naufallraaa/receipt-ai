"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function TopBar() {
  const pathname = usePathname();

  const isReceiptsActive =
    pathname === "/receipts" || pathname.startsWith("/receipts/");
  const isSettingsActive =
    pathname === "/settings" || pathname.startsWith("/settings/");

  return (
    <header className="border-b border-hairline bg-canvas">
      <nav
        aria-label="Navigasi utama"
        className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4"
      >
        <Link
          href="/dashboard"
          className="inline-flex min-h-[44px] items-center text-base font-semibold tracking-tight text-ink"
        >
          ReceiptAI
        </Link>

        <div className="flex items-center gap-3 sm:gap-5">
          <Link
            href="/receipts"
            aria-current={isReceiptsActive ? "page" : undefined}
            className={
              isReceiptsActive
                ? "inline-flex min-h-[44px] items-center px-1.5 text-sm font-semibold text-money"
                : "inline-flex min-h-[44px] items-center px-1.5 text-sm font-medium text-muted hover:text-ink"
            }
          >
            Riwayat
          </Link>
          <Link
            href="/settings"
            aria-current={isSettingsActive ? "page" : undefined}
            className={
              isSettingsActive
                ? "inline-flex min-h-[44px] items-center px-1.5 text-sm font-semibold text-money"
                : "inline-flex min-h-[44px] items-center px-1.5 text-sm font-medium text-muted hover:text-ink"
            }
          >
            Pengaturan
          </Link>
        </div>
      </nav>
    </header>
  );
}
