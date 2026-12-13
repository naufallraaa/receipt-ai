import { z } from "zod";
import { parseReceiptDate } from "@/lib/parsers/date";

const WIB_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function getTodayWibIso(referenceDate: Date = new Date()): string {
  return WIB_DATE_FORMATTER.format(referenceDate);
}

export function getDefaultStatsDateRange(referenceDate: Date = new Date()): {
  from: string;
  to: string;
} {
  const today = getTodayWibIso(referenceDate);
  const firstDayOfMonth = `${today.slice(0, 7)}-01`;
  return {
    from: firstDayOfMonth,
    to: today,
  };
}

const OptionalIsoDateParam = z.preprocess(
  (raw) => {
    if (raw === null || raw === undefined) {
      return undefined;
    }
    if (typeof raw === "string") {
      const trimmed = raw.trim();
      if (!trimmed) {
        return undefined;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        return "__INVALID_DATE__";
      }
      return parseReceiptDate(trimmed) ?? "__INVALID_DATE__";
    }
    return "__INVALID_DATE__";
  },
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD yang valid.")
    .optional()
);

export const StatsSummaryQuerySchema = z
  .object({
    from: OptionalIsoDateParam,
    to: OptionalIsoDateParam,
  })
  .refine((data) => !data.from || !data.to || data.from <= data.to, {
    message: "Tanggal mulai tidak boleh melebihi tanggal akhir.",
    path: ["from"],
  });

export type StatsSummaryQuery = z.infer<typeof StatsSummaryQuerySchema>;

export interface ResolvedStatsDateRange {
  from: string;
  to: string;
  isDefaultRange: boolean;
}

export function resolveStatsDateRange(
  query: StatsSummaryQuery,
  referenceDate: Date = new Date()
): ResolvedStatsDateRange {
  const defaultRange = getDefaultStatsDateRange(referenceDate);

  if (!query.from && !query.to) {
    return {
      ...defaultRange,
      isDefaultRange: true,
    };
  }

  if (query.from && query.to) {
    return {
      from: query.from,
      to: query.to,
      isDefaultRange: false,
    };
  }

  if (query.from) {
    const to = query.from > defaultRange.to ? query.from : defaultRange.to;
    return {
      from: query.from,
      to,
      isDefaultRange: false,
    };
  }

  const resolvedTo = query.to ?? defaultRange.to;
  return {
    from: `${resolvedTo.slice(0, 7)}-01`,
    to: resolvedTo,
    isDefaultRange: false,
  };
}
