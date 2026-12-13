"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function TopBar() {
  const pathname = usePathname();

  const isDashboardActive = pathname === "/dashboard";
  const isReceiptsActive =
    pathname === "/receipts" || pathname.startsWith("/receipts/");
  const isSettingsActive =
    pathname === "/settings" || pathname.startsWith("/settings/");

  return (
    <header className="sticky top-0 z-20 border-b border-hairline bg-canvas/95 backdrop-blur-sm">
      <nav
        aria-label="Navigasi utama"
        className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4"
      >
        <Link
          href="/dashboard"
          aria-current={isDashboardActive ? "page" : undefined}
          className="inline-flex h-11 items-center gap-2 text-base font-semibold tracking-tight text-ink transition-colors duration-150 hover:text-money"
        >
          <span>ReceiptAI</span>
          {isDashboardActive ? (
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-money"
            />
          ) : null}
        </Link>

        <div className="flex items-center gap-2 sm:gap-4">
          <Link
            href="/receipts"
            aria-current={isReceiptsActive ? "page" : undefined}
            className={
              isReceiptsActive
                ? "inline-flex h-11 items-center border-b-2 border-money px-2 text-sm font-semibold text-money"
                : "inline-flex h-11 items-center border-b-2 border-transparent px-2 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink"
            }
          >
            Riwayat
          </Link>
          <Link
            href="/settings"
            aria-current={isSettingsActive ? "page" : undefined}
            className={
              isSettingsActive
                ? "inline-flex h-11 items-center border-b-2 border-money px-2 text-sm font-semibold text-money"
                : "inline-flex h-11 items-center border-b-2 border-transparent px-2 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink"
            }
          >
            Pengaturan
          </Link>
        </div>
      </nav>
    </header>
  );
}
