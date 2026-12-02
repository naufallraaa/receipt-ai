import { describe, expect, it } from "vitest";
import { formatRupiah, parseRupiah } from "@/lib/parsers/rupiah";

describe("parseRupiah", () => {
  it("parses Indonesian thousand-separated amounts", () => {
    expect(parseRupiah("12.500")).toBe(12500);
    expect(parseRupiah("1.250.000")).toBe(1250000);
    expect(parseRupiah("500")).toBe(500);
  });

  it("handles currency prefixes, suffixes, and whitespace", () => {
    expect(parseRupiah("Rp12.500")).toBe(12500);
    expect(parseRupiah("Rp 12.500")).toBe(12500);
    expect(parseRupiah("Rp 12.500,-")).toBe(12500);
    expect(parseRupiah("IDR 250.000")).toBe(250000);
    expect(parseRupiah("  12500  ")).toBe(12500);
  });

  it("rounds comma and dot decimals deterministically using half-down rule", () => {
    expect(parseRupiah("12.500,50")).toBe(12500);
    expect(parseRupiah("12.500,51")).toBe(12501);
    expect(parseRupiah("12.500,75")).toBe(12501);
    expect(parseRupiah("12.500,00")).toBe(12500);
    expect(parseRupiah("12500.50")).toBe(12500);
    expect(parseRupiah("12500.75")).toBe(12501);
    expect(parseRupiah("12,500")).toBe(12500);
  });

  it("handles numeric values and zero cleanly", () => {
    expect(parseRupiah(0)).toBe(0);
    expect(parseRupiah("0")).toBe(0);
    expect(parseRupiah(15000)).toBe(15000);
    expect(parseRupiah(12500.5)).toBe(12500);
    expect(parseRupiah(12500.75)).toBe(12501);
  });

  it("rejects empty strings, gibberish, and disallowed negative values", () => {
    expect(parseRupiah("")).toBeNull();
    expect(parseRupiah("   ")).toBeNull();
    expect(parseRupiah("huruf acak")).toBeNull();
    expect(parseRupiah("Rp")).toBeNull();
    expect(parseRupiah("12.34.56")).toBeNull();
    expect(parseRupiah(null)).toBeNull();
    expect(parseRupiah(undefined)).toBeNull();
    expect(parseRupiah(Number.NaN)).toBeNull();
    expect(parseRupiah("-5.000")).toBeNull();
    expect(parseRupiah("-Rp 5.000", { allowNegative: true })).toBe(-5000);
  });
});

describe("formatRupiah", () => {
  it("formats integer Rupiah amounts in id-ID style", () => {
    expect(formatRupiah(0)).toBe("Rp 0");
    expect(formatRupiah(12500)).toBe("Rp 12.500");
    expect(formatRupiah(1250000)).toBe("Rp 1.250.000");
    expect(formatRupiah(-5000)).toBe("-Rp 5.000");
    expect(formatRupiah(null)).toBe("-");
  });
});
