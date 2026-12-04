import type { DailyUsageSummary } from "@/lib/usage/quota";

interface QuotaNoticeProps {
  usage: DailyUsageSummary;
}

export function QuotaNotice({ usage }: QuotaNoticeProps) {
  const isUserExhausted = usage.userRemaining === 0;
  const isGlobalExhausted = !usage.globalAvailable;
  const isBlocked = isUserExhausted || isGlobalExhausted;

  return (
    <div
      role={isBlocked ? "alert" : "status"}
      className={
        isBlocked
          ? "rounded-[6px] border border-warn-border bg-warn-bg px-4 py-3 text-sm text-warn-text"
          : "flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-hairline bg-surface px-4 py-3 text-sm text-ink"
      }
    >
      {isBlocked ? (
        <div className="space-y-0.5">
          <p className="font-semibold">
            {isGlobalExhausted
              ? "Kuota scan harian sistem sedang penuh"
              : "Kuota scan harian Anda sudah habis"}
          </p>
          <p className="text-xs sm:text-sm">
            Kuota diperbarui setiap hari pukul 00.00 WIB. Foto struk yang sama
            dan pernah dipindai sebelumnya tetap dapat dibuka tanpa memakai
            kuota.
          </p>
        </div>
      ) : (
        <>
          <span className="text-muted">Sisa kuota scan hari ini (WIB)</span>
          <span className="font-mono font-medium text-ink tabular-nums">
            {usage.userRemaining}/{usage.userLimit} scan tersisa
          </span>
        </>
      )}
    </div>
  );
}
