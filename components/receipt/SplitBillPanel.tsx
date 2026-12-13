"use client";

import { useMemo, useRef, useState } from "react";
import type { ReceiptItemRow, ReceiptRow } from "@/lib/db/receipts";
import { formatRupiah } from "@/lib/parsers/rupiah";
import {
  calculateSplitBill,
  formatSplitBillSummaryText,
  resolveSplitItemAmount,
  type ExtraSplitMode,
  type SplitItemInput,
  type SplitParticipant,
} from "@/lib/split-bill/calculator";

interface SplitBillPanelProps {
  receipt: ReceiptRow;
  items: ReceiptItemRow[];
}

const DEFAULT_PARTICIPANTS: SplitParticipant[] = [
  { id: "p-1", name: "Saya" },
  { id: "p-2", name: "Teman 1" },
];

export function SplitBillPanel({ receipt, items }: SplitBillPanelProps) {
  const nextParticipantSeq = useRef(3);
  const [participants, setParticipants] =
    useState<SplitParticipant[]>(DEFAULT_PARTICIPANTS);
  const [newPersonName, setNewPersonName] = useState("");
  const [assignments, setAssignments] = useState<Record<string, string[]>>({});
  const [extraSplitMode, setExtraSplitMode] =
    useState<ExtraSplitMode>("proportional");
  const [copyStatus, setCopyStatus] = useState<string | null>(null);

  const splitItems: SplitItemInput[] = useMemo(
    () =>
      items.map((item) => ({
        id: item.id,
        name: item.name,
        qty: item.qty,
        unitPrice: item.unit_price,
        subtotal: item.subtotal,
      })),
    [items]
  );

  const result = useMemo(
    () =>
      calculateSplitBill({
        merchant: receipt.merchant,
        purchaseDate: receipt.purchase_date,
        items: splitItems,
        tax: receipt.tax,
        serviceCharge: receipt.service_charge,
        discount: receipt.discount,
        receiptTotal: receipt.total,
        participants,
        assignments,
        extraSplitMode,
      }),
    [receipt, splitItems, participants, assignments, extraSplitMode]
  );

  const unassignedSet = useMemo(
    () => new Set(result.unassignedItemIds),
    [result.unassignedItemIds]
  );

  function handleAddParticipant(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = newPersonName.trim();
    const fallbackName = `Teman ${participants.length}`;
    const label = trimmed || fallbackName;
    const id = `p-${nextParticipantSeq.current}`;
    nextParticipantSeq.current += 1;

    setParticipants((prev) => [...prev, { id, name: label }]);
    setNewPersonName("");
    setCopyStatus(null);
  }

  function handleRenameParticipant(id: string, name: string) {
    setParticipants((prev) =>
      prev.map((person) => (person.id === id ? { ...person, name } : person))
    );
  }

  function handleRemoveParticipant(id: string) {
    if (participants.length <= 1) {
      return;
    }
    setParticipants((prev) => prev.filter((person) => person.id !== id));
    setAssignments((prev) => {
      const next: Record<string, string[]> = {};
      for (const [itemId, pids] of Object.entries(prev)) {
        next[itemId] = pids.filter((pid) => pid !== id);
      }
      return next;
    });
    setCopyStatus(null);
  }

  function handleToggleAssignment(itemId: string, participantId: string) {
    setAssignments((prev) => {
      const current = prev[itemId] ?? [];
      const exists = current.includes(participantId);
      const updated = exists
        ? current.filter((pid) => pid !== participantId)
        : [...current, participantId];
      return { ...prev, [itemId]: updated };
    });
    setCopyStatus(null);
  }

  function handleSplitAllEvenly() {
    const allIds = participants.map((p) => p.id);
    const next: Record<string, string[]> = {};
    for (const item of splitItems) {
      next[item.id] = allIds;
    }
    setAssignments(next);
    setCopyStatus(null);
  }

  function handleClearAssignments() {
    setAssignments({});
    setCopyStatus(null);
  }

  async function handleCopySummary() {
    const summaryText = formatSplitBillSummaryText({
      merchant: receipt.merchant,
      purchaseDate: receipt.purchase_date,
      result,
    });

    try {
      await navigator.clipboard.writeText(summaryText);
      setCopyStatus("Ringkasan Split Bill berhasil disalin ke clipboard.");
    } catch {
      setCopyStatus(
        "Browser memblokir salin otomatis. Salin manual dari pratinjau di bawah."
      );
    }
  }

  const hasExtras =
    receipt.tax > 0 || receipt.service_charge > 0 || receipt.discount > 0;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      <div className="space-y-6 lg:col-span-7">
        <section
          aria-labelledby="participants-heading"
          className="rounded-[10px] border border-hairline bg-surface p-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2
                id="participants-heading"
                className="text-base font-semibold text-ink"
              >
                1. Daftar Peserta ({participants.length})
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Tambahkan nama teman yang ikut patungan pada struk ini.
              </p>
            </div>
            {splitItems.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSplitAllEvenly}
                  className="inline-flex h-11 cursor-pointer items-center rounded-[6px] border border-control bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 hover:bg-subtle"
                >
                  Bagi Rata Semua
                </button>
                <button
                  type="button"
                  onClick={handleClearAssignments}
                  className="inline-flex h-11 cursor-pointer items-center rounded-[6px] border border-hairline bg-surface px-3 text-xs font-medium text-muted transition-colors duration-150 hover:bg-subtle hover:text-ink"
                >
                  Reset Pilihan
                </button>
              </div>
            ) : null}
          </div>

          <div className="mt-4 space-y-2.5">
            {participants.map((person, idx) => (
              <div key={person.id} className="flex items-center gap-2">
                <label htmlFor={`person-${person.id}`} className="sr-only">
                  Nama peserta {idx + 1}
                </label>
                <input
                  id={`person-${person.id}`}
                  type="text"
                  value={person.name}
                  onChange={(e) =>
                    handleRenameParticipant(person.id, e.target.value)
                  }
                  placeholder={`Peserta ${idx + 1}`}
                  className="h-11 flex-1 rounded-[6px] border border-control bg-surface px-3 text-base text-ink sm:text-sm"
                />
                {participants.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => handleRemoveParticipant(person.id)}
                    aria-label={`Hapus ${person.name}`}
                    className="inline-flex h-11 min-w-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-control bg-surface px-3 text-xs font-medium text-danger-text transition-colors duration-150 hover:bg-danger-bg"
                  >
                    Hapus
                  </button>
                ) : null}
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddParticipant}
            className="mt-4 flex flex-col gap-2 border-t border-hairline pt-4 sm:flex-row"
          >
            <label htmlFor="new-participant-input" className="sr-only">
              Tambah nama peserta baru
            </label>
            <input
              id="new-participant-input"
              type="text"
              value={newPersonName}
              onChange={(e) => setNewPersonName(e.target.value)}
              placeholder="Tambah nama (misal: Budi)"
              className="h-11 flex-1 rounded-[6px] border border-control bg-surface px-3 text-base text-ink sm:text-sm"
            />
            <button
              type="submit"
              className="inline-flex h-11 cursor-pointer items-center justify-center rounded-[6px] bg-money px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
            >
              + Tambah Orang
            </button>
          </form>
        </section>

        {splitItems.length > 0 ? (
          <section
            aria-labelledby="assign-items-heading"
            className="rounded-[10px] border border-hairline bg-surface p-5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-hairline pb-3">
              <div>
                <h2
                  id="assign-items-heading"
                  className="text-base font-semibold text-ink"
                >
                  2. Tandai Item per Orang
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  Pilih satu nama, atau pilih beberapa nama untuk menu sharing.
                </p>
              </div>
              {result.unassignedItemIds.length > 0 ? (
                <span className="rounded-full bg-warn-bg px-2.5 py-0.5 font-mono text-xs font-medium text-warn-text">
                  {result.unassignedItemIds.length} belum dibagi
                </span>
              ) : (
                <span className="rounded-full bg-money-tint px-2.5 py-0.5 text-xs font-medium text-[#14532D]">
                  Semua item terbagi
                </span>
              )}
            </div>

            <ul className="mt-4 space-y-3">
              {splitItems.map((item) => {
                const amount = resolveSplitItemAmount(item);
                const selectedIds = assignments[item.id] ?? [];
                const isUnassigned = unassignedSet.has(item.id);

                return (
                  <li
                    key={item.id}
                    className={`rounded-[6px] border p-3.5 ${
                      isUnassigned
                        ? "border-warn-border/60 bg-warn-bg/30"
                        : "border-hairline bg-canvas/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink">
                          {item.name}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-muted tabular-nums">
                          {item.qty} x {formatRupiah(item.unitPrice)}
                          {selectedIds.length > 1
                            ? ` · patungan ${selectedIds.length} orang`
                            : ""}
                        </p>
                      </div>
                      <p className="shrink-0 font-mono text-sm font-semibold text-ink tabular-nums">
                        {formatRupiah(amount)}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {participants.map((person) => {
                        const checked = selectedIds.includes(person.id);
                        return (
                          <button
                            key={person.id}
                            type="button"
                            aria-pressed={checked}
                            onClick={() =>
                              handleToggleAssignment(item.id, person.id)
                            }
                            className={
                              checked
                                ? "inline-flex h-11 cursor-pointer items-center rounded-full border border-money bg-money px-3.5 text-xs font-medium text-white transition-colors duration-150 hover:bg-money-hover"
                                : "inline-flex h-11 cursor-pointer items-center rounded-full border border-control bg-surface px-3.5 text-xs font-medium text-ink transition-colors duration-150 hover:bg-subtle"
                            }
                          >
                            {person.name.trim() || "Peserta"}
                          </button>
                        );
                      })}
                    </div>
                  </li>
                );
              })}
            </ul>

            {hasExtras ? (
              <div className="mt-5 border-t border-hairline pt-4">
                <p className="text-xs font-medium text-muted">
                  Pembagian Pajak ({formatRupiah(receipt.tax)}), Service (
                  {formatRupiah(receipt.service_charge)}), & Diskon (
                  {formatRupiah(receipt.discount)})
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={extraSplitMode === "proportional"}
                    onClick={() => setExtraSplitMode("proportional")}
                    className={
                      extraSplitMode === "proportional"
                        ? "inline-flex h-11 cursor-pointer items-center rounded-[6px] border border-money bg-money-tint px-3.5 text-xs font-semibold text-[#14532D]"
                        : "inline-flex h-11 cursor-pointer items-center rounded-[6px] border border-control bg-surface px-3.5 text-xs font-medium text-ink hover:bg-subtle"
                    }
                  >
                    Proporsional sesuai pesanan
                  </button>
                  <button
                    type="button"
                    aria-pressed={extraSplitMode === "equal"}
                    onClick={() => setExtraSplitMode("equal")}
                    className={
                      extraSplitMode === "equal"
                        ? "inline-flex h-11 cursor-pointer items-center rounded-[6px] border border-money bg-money-tint px-3.5 text-xs font-semibold text-[#14532D]"
                        : "inline-flex h-11 cursor-pointer items-center rounded-[6px] border border-control bg-surface px-3.5 text-xs font-medium text-ink hover:bg-subtle"
                    }
                  >
                    Bagi rata antar peserta
                  </button>
                </div>
              </div>
            ) : null}
          </section>
        ) : (
          <section className="rounded-[10px] border border-hairline bg-surface p-5">
            <h2 className="text-base font-semibold text-ink">
              Mode Bagi Rata Total
            </h2>
            <p className="mt-1 text-sm text-muted">
              Struk ini tidak memiliki rincian item terpisah, sehingga total{" "}
              <span className="font-mono font-medium text-ink tabular-nums">
                {formatRupiah(receipt.total)}
              </span>{" "}
              otomatis dibagi rata ke {participants.length} peserta.
            </p>
          </section>
        )}
      </div>

      <aside className="space-y-4 rounded-[10px] border border-hairline bg-surface p-5 lg:sticky lg:top-20 lg:col-span-5">
        <div className="flex items-baseline justify-between gap-2 border-b border-hairline pb-3">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Ringkasan Tagihan
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Total struk: {formatRupiah(result.expectedGrandTotal)}
            </p>
          </div>
          <span className="font-mono text-sm font-semibold text-ink tabular-nums">
            {formatRupiah(result.allocatedGrandTotal)}
          </span>
        </div>

        {result.unassignedItemIds.length > 0 ? (
          <div
            role="status"
            className="rounded-[6px] border border-warn-border bg-warn-bg px-3.5 py-2.5 text-xs text-warn-text"
          >
            Masih ada {result.unassignedItemIds.length} item sebesar{" "}
            <strong className="font-mono tabular-nums">
              {formatRupiah(result.unassignedItemsSubtotal)}
            </strong>{" "}
            yang belum ditandai ke peserta mana pun.
          </div>
        ) : null}

        <ul className="divide-y divide-hairline">
          {result.participantResults.map((person) => {
            const extraNet =
              person.taxShare +
              person.serviceShare -
              person.discountShare +
              person.roundingAdjustment;
            return (
              <li
                key={person.participantId}
                className="space-y-1 py-3 first:pt-1 last:pb-0"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <p className="truncate text-sm font-semibold text-ink">
                    {person.name}
                  </p>
                  <p className="shrink-0 font-mono text-base font-semibold text-money tabular-nums">
                    {formatRupiah(person.totalOwed)}
                  </p>
                </div>
                {result.hasItems ? (
                  <p className="font-mono text-xs text-muted tabular-nums">
                    Item {formatRupiah(person.itemsSubtotal)}
                    {extraNet !== 0
                      ? ` · Pajak/Diskon ${extraNet > 0 ? "+" : "-"}${formatRupiah(Math.abs(extraNet))}`
                      : ""}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>

        <div className="space-y-2 border-t border-hairline pt-4">
          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-[6px] bg-money px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
          >
            Salin Ringkasan (WhatsApp)
          </button>

          {copyStatus ? (
            <p role="status" className="text-xs font-medium text-[#14532D]">
              {copyStatus}
            </p>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
