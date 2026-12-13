"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function ScanFab() {
  const pathname = usePathname();
  const shouldShow = pathname === "/dashboard" || pathname === "/receipts";

  if (!shouldShow) {
    return null;
  }

  return (
    <Link
      href="/scan"
      className="fixed right-5 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-30 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-money px-4.5 py-3 text-sm font-medium text-white shadow-[0_4px_12px_rgba(28,25,23,0.14)] transition-colors duration-150 hover:bg-money-hover md:hidden"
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
      <span>Scan Struk</span>
    </Link>
  );
}
