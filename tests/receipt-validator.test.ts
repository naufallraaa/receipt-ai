import { describe, expect, it } from "vitest";
import {
  dedupeValidationWarnings,
  validateReceiptBusinessRules,
  type ReceiptValidationInput,
} from "@/lib/validators/receipt";

function makeValidReceipt(): ReceiptValidationInput {
  return {
    merchant: "Indomaret Kemang",
    purchase_date: "2026-11-28",
    items: [
      { name: "Aqua 600ml", qty: 2, unit_price: 4000, subtotal: 8000 },
      { name: "Roti Tawar", qty: 1, unit_price: 16500, subtotal: 16500 },
    ],
    subtotal: 24500,
    tax: 0,
    service_charge: 0,
    discount: 1500,
    total: 23000,
    category: "Belanja Harian",
  };
}

describe("validateReceiptBusinessRules", () => {
  it("returns no warnings for consistent receipt amounts and dates", () => {
    const warnings = validateReceiptBusinessRules(makeValidReceipt(), {
      referenceTodayWib: "2026-12-02",
    });
    expect(warnings).toEqual([]);
  });

  it("allows total difference within Rp 100 tolerance and flags above Rp 100", () => {
    const withinTolerance = makeValidReceipt();
    withinTolerance.total = 23100; // diff = 100
    expect(
      validateReceiptBusinessRules(withinTolerance, {
        referenceTodayWib: "2026-12-02",
      })
    ).toEqual([]);

    const aboveTolerance = makeValidReceipt();
    aboveTolerance.total = 23101; // diff = 101
    const warnings = validateReceiptBusinessRules(aboveTolerance, {
      referenceTodayWib: "2026-12-02",
    });
    expect(warnings.map((w) => w.code)).toContain("TOTAL_MISMATCH");

    const totalWarning = warnings.find((w) => w.code === "TOTAL_MISMATCH");
    expect(totalWarning?.expected).toBe(23000);
    expect(totalWarning?.actual).toBe(23101);
    expect(totalWarning?.difference).toBe(101);
  });

  it("flags mismatched item row subtotal and cascades to subtotal/total mismatch", () => {
    const receipt = makeValidReceipt();
    receipt.items[0] = {
      name: "Aqua 600ml",
      qty: 2,
      unit_price: 4000,
      subtotal: 12000,
    };

    const warnings = validateReceiptBusinessRules(receipt, {
      referenceTodayWib: "2026-12-02",
    });
    const codes = warnings.map((w) => w.code);
    expect(codes).toContain("ITEM_SUBTOTAL_MISMATCH");
    expect(codes).toContain("SUBTOTAL_MISMATCH");
    expect(codes).toContain("TOTAL_MISMATCH");

    const itemWarning = warnings.find(
      (w) => w.code === "ITEM_SUBTOTAL_MISMATCH"
    );
    expect(itemWarning?.item_index).toBe(0);
  });

  it("flags future dates, overly old dates (> 5 years), and respects leap year boundary", () => {
    const futureReceipt = makeValidReceipt();
    futureReceipt.purchase_date = "2026-12-03";
    expect(
      validateReceiptBusinessRules(futureReceipt, {
        referenceTodayWib: "2026-12-02",
      }).map((w) => w.code)
    ).toEqual(["DATE_IN_FUTURE"]);

    const oldReceipt = makeValidReceipt();
    oldReceipt.purchase_date = "2020-01-01";
    expect(
      validateReceiptBusinessRules(oldReceipt, {
        referenceTodayWib: "2026-12-02",
      }).map((w) => w.code)
    ).toEqual(["DATE_TOO_OLD"]);

    const leapBoundaryOk = makeValidReceipt();
    leapBoundaryOk.purchase_date = "2019-02-28";
    expect(
      validateReceiptBusinessRules(leapBoundaryOk, {
        referenceTodayWib: "2024-02-29",
      })
    ).toEqual([]);
  });

  it("flags negative values, invalid qty, invalid category, and null required fields", () => {
    const broken: ReceiptValidationInput = {
      merchant: null,
      purchase_date: null,
      items: [{ name: "Kopi", qty: 0, unit_price: -5000, subtotal: 0 }],
      subtotal: 0,
      tax: -100,
      service_charge: 0,
      discount: 0,
      total: null,
      category: "Kripto",
    };

    const warnings = validateReceiptBusinessRules(broken, {
      referenceTodayWib: "2026-12-02",
    });
    const codes = warnings.map((w) => w.code);
    expect(codes).toContain("MISSING_FIELD");
    expect(codes).toContain("INVALID_QTY");
    expect(codes).toContain("NEGATIVE_AMOUNT");
    expect(codes).toContain("INVALID_CATEGORY");
  });

  it("deduplicates identical warnings by code, field, and item_index", () => {
    const deduped = dedupeValidationWarnings([
      { code: "TOTAL_MISMATCH", field: "total", message: "Msg 1" },
      { code: "TOTAL_MISMATCH", field: "total", message: "Msg 2" },
      {
        code: "ITEM_SUBTOTAL_MISMATCH",
        field: "items",
        item_index: 0,
        message: "Row 0",
      },
      {
        code: "ITEM_SUBTOTAL_MISMATCH",
        field: "items",
        item_index: 1,
        message: "Row 1",
      },
    ]);

    expect(deduped).toHaveLength(3);
  });
});
