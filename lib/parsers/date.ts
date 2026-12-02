const MONTH_MAP: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  february: 2,
  peb: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  agt: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  october: 10,
  nov: 11,
  nop: 11,
  november: 11,
  des: 12,
  desember: 12,
  dec: 12,
  december: 12,
};

const ID_DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

function expandTwoDigitYear(year: number): number {
  return year <= 69 ? 2000 + year : 1900 + year;
}

function buildValidatedIsoDate(
  year: number,
  month: number,
  day: number
): string | null {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1900 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }

  const candidate = new Date(Date.UTC(year, month - 1, day));
  if (
    candidate.getUTCFullYear() !== year ||
    candidate.getUTCMonth() !== month - 1 ||
    candidate.getUTCDate() !== day
  ) {
    return null;
  }

  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

/**
 * Parses common Indonesian and ISO receipt date formats into ISO YYYY-MM-DD.
 * Returns null for empty or invalid calendar dates (e.g. 30/02/2026).
 */
export function parseReceiptDate(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  // 1. ISO date or timestamp: 2026-11-28 or 2026-11-28T14:30:00+07:00
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(trimmed);
  if (isoMatch?.[1] && isoMatch[2] && isoMatch[3]) {
    return buildValidatedIsoDate(
      Number.parseInt(isoMatch[1], 10),
      Number.parseInt(isoMatch[2], 10),
      Number.parseInt(isoMatch[3], 10)
    );
  }

  // 2. Slash-separated YYYY/MM/DD
  const ymdSlash = /^(\d{4})\/(\d{1,2})\/(\d{1,2})(?:\s.*)?$/.exec(trimmed);
  if (ymdSlash?.[1] && ymdSlash[2] && ymdSlash[3]) {
    return buildValidatedIsoDate(
      Number.parseInt(ymdSlash[1], 10),
      Number.parseInt(ymdSlash[2], 10),
      Number.parseInt(ymdSlash[3], 10)
    );
  }

  // 3. Indonesian numeric DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, or DD/MM/YY
  const dmyNumeric =
    /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})(?:\s.*)?$/.exec(trimmed);
  if (dmyNumeric?.[1] && dmyNumeric[2] && dmyNumeric[3]) {
    const day = Number.parseInt(dmyNumeric[1], 10);
    const month = Number.parseInt(dmyNumeric[2], 10);
    const rawYear = Number.parseInt(dmyNumeric[3], 10);
    const year =
      dmyNumeric[3].length === 2 ? expandTwoDigitYear(rawYear) : rawYear;
    return buildValidatedIsoDate(year, month, day);
  }

  // 4. Textual months: "28 Nov 2026", "1 Agu 2026", "02 Mei, 2026 14:20"
  const textMonth =
    /^(\d{1,2})[\s-]+([A-Za-z]+),?[\s-]+(\d{2}|\d{4})(?:\s.*)?$/.exec(trimmed);
  if (textMonth?.[1] && textMonth[2] && textMonth[3]) {
    const day = Number.parseInt(textMonth[1], 10);
    const month = MONTH_MAP[textMonth[2].toLowerCase()];
    if (!month) {
      return null;
    }
    const rawYear = Number.parseInt(textMonth[3], 10);
    const year =
      textMonth[3].length === 2 ? expandTwoDigitYear(rawYear) : rawYear;
    return buildValidatedIsoDate(year, month, day);
  }

  return null;
}

/** Formats an ISO date string into Indonesian display format ("28 Nov 2026"). */
export function formatIndonesianDate(
  isoDate: string | null | undefined
): string {
  const normalized = parseReceiptDate(isoDate);
  if (!normalized) {
    return "-";
  }
  const dateObj = new Date(`${normalized}T12:00:00Z`);
  return ID_DATE_FORMATTER.format(dateObj);
}
