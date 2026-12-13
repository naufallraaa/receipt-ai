import { formatIndonesianDate } from "@/lib/parsers/date";
import { formatRupiah } from "@/lib/parsers/rupiah";

export type ExtraSplitMode = "proportional" | "equal";

export interface SplitParticipant {
  id: string;
  name: string;
}

export interface SplitItemInput {
  id: string;
  name: string;
  qty: number;
  unitPrice: number | null;
  subtotal: number | null;
}

export interface SplitBillInput {
  merchant: string | null;
  purchaseDate: string | null;
  items: SplitItemInput[];
  tax: number;
  serviceCharge: number;
  discount: number;
  receiptTotal: number | null;
  participants: SplitParticipant[];
  /** Map of itemId -> array of participantIds sharing that item */
  assignments: Record<string, string[]>;
  extraSplitMode: ExtraSplitMode;
}

export interface ParticipantItemShare {
  itemId: string;
  itemName: string;
  shareAmount: number;
  sharedByCount: number;
}

export interface ParticipantSplitResult {
  participantId: string;
  name: string;
  itemsSubtotal: number;
  taxShare: number;
  serviceShare: number;
  discountShare: number;
  roundingAdjustment: number;
  totalOwed: number;
  items: ParticipantItemShare[];
}

export interface SplitBillResult {
  hasItems: boolean;
  mode: ExtraSplitMode;
  assignedItemsSubtotal: number;
  unassignedItemsSubtotal: number;
  unassignedItemIds: string[];
  allocatedGrandTotal: number;
  expectedGrandTotal: number;
  participantResults: ParticipantSplitResult[];
}

/**
 * Resolves an item's integer Rupiah amount from subtotal or qty * unitPrice.
 */
export function resolveSplitItemAmount(item: SplitItemInput): number {
  if (typeof item.subtotal === "number" && Number.isFinite(item.subtotal)) {
    return Math.max(0, Math.trunc(item.subtotal));
  }
  if (typeof item.unitPrice === "number" && Number.isFinite(item.unitPrice)) {
    return Math.max(0, Math.trunc(item.qty * item.unitPrice));
  }
  return 0;
}

/**
 * Allocates an integer Rupiah amount proportionally across integer weights
 * using the largest-remainder method with BigInt arithmetic so the returned
 * shares always sum to the exact totalAmount with zero floating-point drift.
 */
export function allocateIntegerProportional(
  totalAmount: number,
  weights: number[]
): number[] {
  const count = weights.length;
  if (count === 0) {
    return [];
  }

  const intTotal = Math.trunc(totalAmount);
  if (intTotal === 0) {
    return Array.from({ length: count }, () => 0);
  }

  const sign = intTotal < 0 ? -1 : 1;
  const absTotal = BigInt(Math.abs(intTotal));
  const sanitizedWeights = weights.map((w) =>
    Number.isFinite(w) && w > 0 ? BigInt(Math.trunc(w)) : BigInt(0)
  );
  const sumWeights = sanitizedWeights.reduce((acc, w) => acc + w, BigInt(0));

  const effectiveWeights =
    sumWeights > BigInt(0)
      ? sanitizedWeights
      : Array.from({ length: count }, () => BigInt(1));
  const totalWeight = sumWeights > BigInt(0) ? sumWeights : BigInt(count);

  const shares: number[] = [];
  const remainders: Array<{ index: number; rem: bigint }> = [];
  let distributed = 0;

  for (let i = 0; i < count; i += 1) {
    const w = effectiveWeights[i] ?? BigInt(0);
    const numerator = absTotal * w;
    const base = Number(numerator / totalWeight);
    const rem = numerator % totalWeight;
    shares.push(base);
    distributed += base;
    remainders.push({ index: i, rem });
  }

  const leftover = Number(absTotal) - distributed;
  if (leftover > 0) {
    remainders.sort((a, b) => {
      if (b.rem > a.rem) return 1;
      if (b.rem < a.rem) return -1;
      return a.index - b.index;
    });

    for (let i = 0; i < leftover; i += 1) {
      const target = remainders[i];
      if (target) {
        shares[target.index] = (shares[target.index] ?? 0) + 1;
      }
    }
  }

  return shares.map((val) => {
    const signed = val * sign;
    return signed === 0 ? 0 : signed;
  });
}

export function calculateSplitBill(input: SplitBillInput): SplitBillResult {
  const validParticipants = input.participants.filter(
    (p) => p.id.trim().length > 0
  );
  const participantIndexById = new Map<string, number>();
  validParticipants.forEach((p, idx) => participantIndexById.set(p.id, idx));

  const tax = Math.max(0, Math.trunc(input.tax));
  const serviceCharge = Math.max(0, Math.trunc(input.serviceCharge));
  const discount = Math.max(0, Math.trunc(input.discount));

  const results: ParticipantSplitResult[] = validParticipants.map((p) => ({
    participantId: p.id,
    name: p.name.trim() || "Peserta",
    itemsSubtotal: 0,
    taxShare: 0,
    serviceShare: 0,
    discountShare: 0,
    roundingAdjustment: 0,
    totalOwed: 0,
    items: [],
  }));

  // Mode A: receipt without separate item rows -> split total equally
  if (input.items.length === 0) {
    const expectedTotal = Math.max(0, Math.trunc(input.receiptTotal ?? 0));
    if (results.length > 0) {
      const shares = allocateIntegerProportional(
        expectedTotal,
        results.map(() => 1)
      );
      results.forEach((r, idx) => {
        const amount = shares[idx] ?? 0;
        r.itemsSubtotal = amount;
        r.totalOwed = amount;
      });
    }
    return {
      hasItems: false,
      mode: "equal",
      assignedItemsSubtotal: expectedTotal,
      unassignedItemsSubtotal: 0,
      unassignedItemIds: [],
      allocatedGrandTotal: results.reduce((sum, r) => sum + r.totalOwed, 0),
      expectedGrandTotal: expectedTotal,
      participantResults: results,
    };
  }

  // Mode B: item-level assignment
  let assignedItemsSubtotal = 0;
  let unassignedItemsSubtotal = 0;
  const unassignedItemIds: string[] = [];

  for (const item of input.items) {
    const amount = resolveSplitItemAmount(item);
    const rawAssignees = input.assignments[item.id] ?? [];
    const uniqueIndices = Array.from(
      new Set(
        rawAssignees
          .map((pid) => participantIndexById.get(pid))
          .filter((idx): idx is number => idx !== undefined)
      )
    );

    if (uniqueIndices.length === 0) {
      unassignedItemsSubtotal += amount;
      unassignedItemIds.push(item.id);
      continue;
    }

    assignedItemsSubtotal += amount;
    const itemShares = allocateIntegerProportional(
      amount,
      uniqueIndices.map(() => 1)
    );

    uniqueIndices.forEach((participantIdx, pos) => {
      const share = itemShares[pos] ?? 0;
      const target = results[participantIdx];
      if (!target) {
        return;
      }
      target.itemsSubtotal += share;
      target.items.push({
        itemId: item.id,
        itemName: item.name,
        shareAmount: share,
        sharedByCount: uniqueIndices.length,
      });
    });
  }

  const allItemsAssigned = unassignedItemIds.length === 0;
  const activeIndices = results
    .map((r, idx) => (r.items.length > 0 ? idx : -1))
    .filter((idx) => idx >= 0);

  if (activeIndices.length > 0) {
    const weights =
      input.extraSplitMode === "proportional"
        ? activeIndices.map((idx) => results[idx]?.itemsSubtotal ?? 0)
        : activeIndices.map(() => 1);

    // Scale extras proportionally to assigned fraction if some items remain unassigned
    const totalItemsSum = assignedItemsSubtotal + unassignedItemsSubtotal;
    const allocatableTax =
      allItemsAssigned || totalItemsSum === 0
        ? tax
        : Math.round((tax * assignedItemsSubtotal) / totalItemsSum);
    const allocatableService =
      allItemsAssigned || totalItemsSum === 0
        ? serviceCharge
        : Math.round((serviceCharge * assignedItemsSubtotal) / totalItemsSum);
    const allocatableDiscount =
      allItemsAssigned || totalItemsSum === 0
        ? discount
        : Math.round((discount * assignedItemsSubtotal) / totalItemsSum);

    const taxShares = allocateIntegerProportional(allocatableTax, weights);
    const serviceShares = allocateIntegerProportional(
      allocatableService,
      weights
    );
    const discountShares = allocateIntegerProportional(
      allocatableDiscount,
      weights
    );

    activeIndices.forEach((participantIdx, pos) => {
      const target = results[participantIdx];
      if (!target) {
        return;
      }
      target.taxShare = taxShares[pos] ?? 0;
      target.serviceShare = serviceShares[pos] ?? 0;
      target.discountShare = discountShares[pos] ?? 0;
    });

    // If all items are assigned and receiptTotal differs slightly (e.g. store rounding <= Rp 100),
    // reconcile so grand total matches the printed receipt exactly.
    if (allItemsAssigned && input.receiptTotal !== null) {
      const computedSum = results.reduce(
        (sum, r) =>
          sum + r.itemsSubtotal + r.taxShare + r.serviceShare - r.discountShare,
        0
      );
      const delta = Math.trunc(input.receiptTotal) - computedSum;
      if (delta !== 0 && Math.abs(delta) <= 500) {
        const adjShares = allocateIntegerProportional(delta, weights);
        activeIndices.forEach((participantIdx, pos) => {
          const target = results[participantIdx];
          if (target) {
            target.roundingAdjustment = adjShares[pos] ?? 0;
          }
        });
      }
    }
  }

  for (const r of results) {
    r.totalOwed = Math.max(
      0,
      r.itemsSubtotal +
        r.taxShare +
        r.serviceShare -
        r.discountShare +
        r.roundingAdjustment
    );
  }

  const expectedGrandTotal =
    input.receiptTotal !== null
      ? Math.max(0, Math.trunc(input.receiptTotal))
      : Math.max(
          0,
          assignedItemsSubtotal +
            unassignedItemsSubtotal +
            tax +
            serviceCharge -
            discount
        );

  return {
    hasItems: true,
    mode: input.extraSplitMode,
    assignedItemsSubtotal,
    unassignedItemsSubtotal,
    unassignedItemIds,
    allocatedGrandTotal: results.reduce((sum, r) => sum + r.totalOwed, 0),
    expectedGrandTotal,
    participantResults: results,
  };
}

export function formatSplitBillSummaryText(params: {
  merchant: string | null;
  purchaseDate: string | null;
  result: SplitBillResult;
}): string {
  const { merchant, purchaseDate, result } = params;
  const lines: string[] = [];

  lines.push(`Split Bill: ${merchant ?? "Struk Belanja"}`);
  if (purchaseDate) {
    lines.push(`Tanggal: ${formatIndonesianDate(purchaseDate)}`);
  }
  lines.push(`Total Struk: ${formatRupiah(result.expectedGrandTotal)}`);
  if (result.hasItems) {
    lines.push(
      `Pajak/Service/Diskon: ${result.mode === "proportional" ? "Proporsional" : "Bagi Rata"}`
    );
  }
  lines.push("");

  result.participantResults.forEach((person, idx) => {
    lines.push(`${idx + 1}. ${person.name}: ${formatRupiah(person.totalOwed)}`);
    if (result.hasItems) {
      if (person.items.length === 0) {
        lines.push("   Belum ada item dipilih");
      } else {
        const itemLabels = person.items
          .map((item) =>
            item.sharedByCount > 1
              ? `${item.itemName} (patungan ${item.sharedByCount})`
              : item.itemName
          )
          .join(", ");
        lines.push(
          `   Item: ${formatRupiah(person.itemsSubtotal)} (${itemLabels})`
        );
      }

      const extraNet =
        person.taxShare +
        person.serviceShare -
        person.discountShare +
        person.roundingAdjustment;
      if (extraNet !== 0) {
        const sign = extraNet > 0 ? "+" : "-";
        lines.push(
          `   Pajak/Service/Diskon: ${sign}${formatRupiah(Math.abs(extraNet))}`
        );
      }
    }
  });

  if (result.unassignedItemIds.length > 0) {
    lines.push("");
    lines.push(
      `Catatan: ${result.unassignedItemIds.length} item (${formatRupiah(result.unassignedItemsSubtotal)}) belum ditandai.`
    );
  }

  return lines.join("\n");
}
