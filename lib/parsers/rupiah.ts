export interface ParseRupiahOptions {
  allowNegative?: boolean;
}

const RUPIAH_FORMATTER = new Intl.NumberFormat("id-ID");

function applyHalfDownRounding(intPart: number, fracDigits: string): number {
  if (!fracDigits) {
    return intPart;
  }

  const first = fracDigits.charAt(0);
  if (first > "5") {
    return intPart + 1;
  }
  if (first < "5") {
    return intPart;
  }

  // Exactly .5 or .500... rounds down per Indonesian receipt convention ("12.500,50" -> 12500)
  const hasNonZeroTail = /[1-9]/.test(fracDigits.slice(1));
  return hasNonZeroTail ? intPart + 1 : intPart;
}

function parseNumericToken(token: string): {
  intPart: number;
  fracDigits: string;
} | null {
  // Case A: Indonesian thousands separator with optional comma decimal ("12.500", "1.250.000,50")
  const idGrouped = /^(\d{1,3}(?:\.\d{3})+)(?:,(\d+))?$/.exec(token);
  if (idGrouped?.[1]) {
    const intPart = Number.parseInt(idGrouped[1].replaceAll(".", ""), 10);
    return Number.isSafeInteger(intPart)
      ? { intPart, fracDigits: idGrouped[2] ?? "" }
      : null;
  }

  // Case B: Comma thousands separator with optional dot decimal ("12,500", "1,250,000.50")
  // Must run before plain-digits comma-decimal so "12,500" parses as 12500, not 12.5.
  const enGrouped = /^(\d{1,3}(?:,\d{3})+)(?:\.(\d+))?$/.exec(token);
  if (enGrouped?.[1]) {
    const intPart = Number.parseInt(enGrouped[1].replaceAll(",", ""), 10);
    return Number.isSafeInteger(intPart)
      ? { intPart, fracDigits: enGrouped[2] ?? "" }
      : null;
  }

  // Case C: Plain digits with optional comma decimal ("12500", "12500,50")
  const idPlain = /^(\d+)(?:,(\d+))?$/.exec(token);
  if (idPlain?.[1]) {
    const intPart = Number.parseInt(idPlain[1], 10);
    return Number.isSafeInteger(intPart)
      ? { intPart, fracDigits: idPlain[2] ?? "" }
      : null;
  }

  // Case D: Plain digits with dot decimal (1-2 decimals or 4+ decimals, e.g. "12500.50")
  const dotDecimal = /^(\d+)\.(\d{1,2}|\d{4,})$/.exec(token);
  if (dotDecimal?.[1] && dotDecimal[2]) {
    const intPart = Number.parseInt(dotDecimal[1], 10);
    return Number.isSafeInteger(intPart)
      ? { intPart, fracDigits: dotDecimal[2] }
      : null;
  }

  return null;
}

/**
 * Parses Indonesian Rupiah currency strings or numbers into an integer Rupiah value.
 * Returns null for empty, malformed, or disallowed negative inputs.
 */
export function parseRupiah(
  value: unknown,
  options: ParseRupiahOptions = {}
): number | null {
  const allowNegative = options.allowNegative ?? false;

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      return null;
    }
    if (value < 0 && !allowNegative) {
      return null;
    }

    const absStr = Math.abs(value).toString();
    if (absStr.includes("e") || absStr.includes("E")) {
      return null;
    }
    const [intDigits = "0", fracDigits = ""] = absStr.split(".");
    const intPart = Number.parseInt(intDigits, 10);
    if (!Number.isSafeInteger(intPart)) {
      return null;
    }

    const rounded = applyHalfDownRounding(intPart, fracDigits);
    if (rounded === 0) {
      return 0;
    }
    return value < 0 ? -rounded : rounded;
  }

  if (typeof value !== "string") {
    return null;
  }

  let cleaned = value.trim();
  if (!cleaned) {
    return null;
  }

  // Strip common Indonesian currency suffixes and prefixes
  cleaned = cleaned.replace(/,-$/, "").trim();
  cleaned = cleaned.replace(/^(?:rp|idr)\.?\s*/i, "").trim();

  let isNegative = false;
  if (cleaned.startsWith("-")) {
    isNegative = true;
    cleaned = cleaned.slice(1).trim();
  } else if (cleaned.startsWith("+")) {
    cleaned = cleaned.slice(1).trim();
  }

  // Handle cases like "-Rp 12.500"
  cleaned = cleaned.replace(/^(?:rp|idr)\.?\s*/i, "").trim();

  if (!cleaned || (isNegative && !allowNegative)) {
    return null;
  }

  const parsed = parseNumericToken(cleaned);
  if (!parsed) {
    return null;
  }

  const rounded = applyHalfDownRounding(parsed.intPart, parsed.fracDigits);
  if (!Number.isSafeInteger(rounded)) {
    return null;
  }

  if (rounded === 0) {
    return 0;
  }

  return isNegative ? -rounded : rounded;
}

/** Formats an integer Rupiah amount for Indonesian display ("Rp 12.500"). */
export function formatRupiah(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return "-";
  }
  const rounded = Math.trunc(amount);
  if (rounded < 0) {
    return `-Rp ${RUPIAH_FORMATTER.format(Math.abs(rounded))}`;
  }
  return `Rp ${RUPIAH_FORMATTER.format(rounded)}`;
}
