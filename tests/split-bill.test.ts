import { describe, expect, it } from "vitest";
import {
  allocateIntegerProportional,
  calculateSplitBill,
  formatSplitBillSummaryText,
} from "@/lib/split-bill/calculator";

describe("Split Bill integer Rupiah calculator", () => {
  it("allocates indivisible amounts cleanly without Rp 1 drift (largest remainder)", () => {
    const shares = allocateIntegerProportional(10000, [1, 1, 1]);
    expect(shares).toEqual([3334, 3333, 3333]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(10000);

    const negativeShares = allocateIntegerProportional(-1000, [1, 1, 1]);
    expect(negativeShares).toEqual([-334, -333, -333]);
    expect(negativeShares.reduce((a, b) => a + b, 0)).toBe(-1000);
  });

  it("splits personal items, shared items, and proportional tax/service/discount accurately", () => {
    const result = calculateSplitBill({
      merchant: "Kedai Kopi Nusantara",
      purchaseDate: "2026-12-13",
      items: [
        {
          id: "i1",
          name: "Kopi Susu",
          qty: 1,
          unitPrice: 30000,
          subtotal: 30000,
        },
        {
          id: "i2",
          name: "Matcha Latte",
          qty: 1,
          unitPrice: 60000,
          subtotal: 60000,
        },
        {
          id: "i3",
          name: "Kentang Goreng Sharing",
          qty: 1,
          unitPrice: 30000,
          subtotal: 30000,
        },
      ],
      tax: 12000,
      serviceCharge: 6000,
      discount: 6000,
      receiptTotal: 132000,
      participants: [
        { id: "p1", name: "Opay" },
        { id: "p2", name: "Budi" },
      ],
      assignments: {
        i1: ["p1"],
        i2: ["p2"],
        i3: ["p1", "p2"],
      },
      extraSplitMode: "proportional",
    });

    // Opay subtotal = 30k + 15k = 45k (37.5%), Budi subtotal = 60k + 15k = 75k (62.5%)
    // Net extras = 12k + 6k - 6k = +12k -> Opay +4.5k = 49.5k, Budi +7.5k = 82.5k
    expect(result.unassignedItemIds).toEqual([]);
    expect(result.allocatedGrandTotal).toBe(132000);
    expect(result.participantResults[0]?.itemsSubtotal).toBe(45000);
    expect(result.participantResults[0]?.totalOwed).toBe(49500);
    expect(result.participantResults[1]?.itemsSubtotal).toBe(75000);
    expect(result.participantResults[1]?.totalOwed).toBe(82500);
  });

  it("supports equal extra split mode and flags unassigned items", () => {
    const result = calculateSplitBill({
      merchant: "Warung Makan",
      purchaseDate: "2026-12-13",
      items: [
        {
          id: "i1",
          name: "Ayam Bakar",
          qty: 1,
          unitPrice: 30000,
          subtotal: 30000,
        },
        {
          id: "i2",
          name: "Nasi Goreng",
          qty: 1,
          unitPrice: 20000,
          subtotal: 20000,
        },
        { id: "i3", name: "Es Teh", qty: 1, unitPrice: 10000, subtotal: 10000 },
      ],
      tax: 6000,
      serviceCharge: 0,
      discount: 0,
      receiptTotal: 66000,
      participants: [
        { id: "p1", name: "Opay" },
        { id: "p2", name: "Rina" },
      ],
      assignments: {
        i1: ["p1"],
        i2: ["p2"],
      },
      extraSplitMode: "equal",
    });

    expect(result.unassignedItemIds).toEqual(["i3"]);
    expect(result.unassignedItemsSubtotal).toBe(10000);
    // Assigned fraction = 50k/60k -> allocatable tax = 5000 -> equal split 2500 each
    expect(result.participantResults[0]?.taxShare).toBe(2500);
    expect(result.participantResults[1]?.taxShare).toBe(2500);
  });

  it("splits receipt total evenly when receipt has no separate items", () => {
    const result = calculateSplitBill({
      merchant: "Parkir & Tol",
      purchaseDate: "2026-12-13",
      items: [],
      tax: 0,
      serviceCharge: 0,
      discount: 0,
      receiptTotal: 50000,
      participants: [
        { id: "p1", name: "Opay" },
        { id: "p2", name: "Budi" },
        { id: "p3", name: "Rina" },
      ],
      assignments: {},
      extraSplitMode: "proportional",
    });

    expect(result.hasItems).toBe(false);
    expect(result.allocatedGrandTotal).toBe(50000);
    expect(result.participantResults.map((p) => p.totalOwed)).toEqual([
      16667, 16667, 16666,
    ]);
  });

  it("formats a clean WhatsApp-ready summary text", () => {
    const result = calculateSplitBill({
      merchant: "Kedai Kopi",
      purchaseDate: "2026-12-13",
      items: [
        {
          id: "i1",
          name: "Kopi Susu",
          qty: 1,
          unitPrice: 25000,
          subtotal: 25000,
        },
        {
          id: "i2",
          name: "Roti Bakar",
          qty: 1,
          unitPrice: 20000,
          subtotal: 20000,
        },
      ],
      tax: 4500,
      serviceCharge: 0,
      discount: 0,
      receiptTotal: 49500,
      participants: [
        { id: "p1", name: "Opay" },
        { id: "p2", name: "Budi" },
      ],
      assignments: {
        i1: ["p1"],
        i2: ["p1", "p2"],
      },
      extraSplitMode: "proportional",
    });

    const text = formatSplitBillSummaryText({
      merchant: "Kedai Kopi",
      purchaseDate: "2026-12-13",
      result,
    });

    expect(text).toContain("Split Bill: Kedai Kopi");
    expect(text).toContain("1. Opay:");
    expect(text).toContain("Roti Bakar (patungan 2)");
    expect(text).toContain("2. Budi:");
  });
});
