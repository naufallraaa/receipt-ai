import { describe, expect, it } from "vitest";
import { formatIndonesianDate, parseReceiptDate } from "@/lib/parsers/date";

describe("parseReceiptDate", () => {
  it("parses ISO dates and timestamps", () => {
    expect(parseReceiptDate("2026-11-28")).toBe("2026-11-28");
    expect(parseReceiptDate("2026-11-28T14:30:00+07:00")).toBe("2026-11-28");
    expect(parseReceiptDate("2026/11/28")).toBe("2026-11-28");
  });

  it("parses numeric Indonesian DD/MM/YYYY, DD-MM-YYYY, and 2-digit years", () => {
    expect(parseReceiptDate("28/11/2026")).toBe("2026-11-28");
    expect(parseReceiptDate("28-11-2026")).toBe("2026-11-28");
    expect(parseReceiptDate("28.11.2026")).toBe("2026-11-28");
    expect(parseReceiptDate("28/11/26")).toBe("2026-11-28");
    expect(parseReceiptDate("02/12/2026 22:15")).toBe("2026-12-02");
  });

  it("parses Indonesian and English textual months", () => {
    expect(parseReceiptDate("1 Agu 2026")).toBe("2026-08-01");
    expect(parseReceiptDate("17 Agustus 2026")).toBe("2026-08-17");
    expect(parseReceiptDate("05 Okt 2026 10:15")).toBe("2026-10-05");
    expect(parseReceiptDate("12 Des 2026")).toBe("2026-12-12");
    expect(parseReceiptDate("2 Mei 2026")).toBe("2026-05-02");
    expect(parseReceiptDate("17 Jan 26")).toBe("2026-01-17");
    expect(parseReceiptDate("28 Nov, 2026")).toBe("2026-11-28");
  });

  it("handles leap years accurately and rejects invalid calendar dates", () => {
    expect(parseReceiptDate("29/02/2024")).toBe("2024-02-29");
    expect(parseReceiptDate("29/02/2026")).toBeNull();
    expect(parseReceiptDate("30/02/2026")).toBeNull();
    expect(parseReceiptDate("31/04/2026")).toBeNull();
    expect(parseReceiptDate("99/99/2026")).toBeNull();
    expect(parseReceiptDate("")).toBeNull();
    expect(parseReceiptDate("   ")).toBeNull();
    expect(parseReceiptDate("kemarin sore")).toBeNull();
    expect(parseReceiptDate(null)).toBeNull();
  });
});

describe("formatIndonesianDate", () => {
  it("formats ISO dates into readable Indonesian short dates", () => {
    expect(formatIndonesianDate("2026-11-28")).toBe("28 Nov 2026");
    expect(formatIndonesianDate("2026-08-17")).toBe("17 Agu 2026");
    expect(formatIndonesianDate(null)).toBe("-");
    expect(formatIndonesianDate("invalid")).toBe("-");
  });
});
