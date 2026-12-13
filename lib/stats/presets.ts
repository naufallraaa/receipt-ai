import { getTodayWibIso } from "@/lib/stats/schemas";

export interface DateRangePreset {
  id: "this-month" | "last-month" | "last-30-days" | "last-6-months";
  label: string;
  from: string;
  to: string;
}

function formatUtcIso(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Generates deterministic Indonesian WIB quick date presets for Dashboard and Receipts.
 */
export function getDateRangePresets(
  referenceDate: Date = new Date()
): DateRangePreset[] {
  const todayIso = getTodayWibIso(referenceDate);
  const year = Number.parseInt(todayIso.slice(0, 4), 10);
  const month = Number.parseInt(todayIso.slice(5, 7), 10);
  const day = Number.parseInt(todayIso.slice(8, 10), 10);

  const todayUtc = new Date(Date.UTC(year, month - 1, day));
  const thisMonthStart = new Date(Date.UTC(year, month - 1, 1));
  const lastMonthStart = new Date(Date.UTC(year, month - 2, 1));
  const lastMonthEnd = new Date(Date.UTC(year, month - 1, 0));
  const thirtyDaysAgo = new Date(Date.UTC(year, month - 1, day - 29));
  const sixMonthsStart = new Date(Date.UTC(year, month - 6, 1));

  return [
    {
      id: "this-month",
      label: "Bulan Ini",
      from: formatUtcIso(thisMonthStart),
      to: formatUtcIso(todayUtc),
    },
    {
      id: "last-month",
      label: "Bulan Lalu",
      from: formatUtcIso(lastMonthStart),
      to: formatUtcIso(lastMonthEnd),
    },
    {
      id: "last-30-days",
      label: "30 Hari Terakhir",
      from: formatUtcIso(thirtyDaysAgo),
      to: formatUtcIso(todayUtc),
    },
    {
      id: "last-6-months",
      label: "6 Bulan",
      from: formatUtcIso(sixMonthsStart),
      to: formatUtcIso(todayUtc),
    },
  ];
}
