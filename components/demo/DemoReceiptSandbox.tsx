"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { RECEIPT_CATEGORIES, type ReceiptCategory } from "@/lib/ai/schemas";
import type { DemoReceiptSample } from "@/lib/demo/samples";
import { formatIndonesianDate } from "@/lib/parsers/date";
import { formatRupiah, parseRupiah } from "@/lib/parsers/rupiah";
import { validateReceiptBusinessRules } from "@/lib/validators/receipt";

interface DemoReceiptSandboxProps {
  samples: DemoReceiptSample[];
}

interface EditableItem {
  key: string;
  name: string;
  qty: string;
  unitPrice: string;
  subtotal: string;
}

interface DemoSavedEntry {
  id: string;
  merchant: string;
  purchaseDate: string;
  category: string;
  total: number;
}

function toAmountInput(value: number | null): string {
  return value === null ? "" : String(value);
}

function buildFormState(sample: DemoReceiptSample) {
  return {
    merchant: sample.extraction.merchant ?? "",
    purchaseDate: sample.extraction.date ?? "",
    category: (sample.extraction.category ?? "") as ReceiptCategory | "",
    tax: toAmountInput(sample.extraction.tax),
    serviceCharge: toAmountInput(sample.extraction.service_charge),
    discount: toAmountInput(sample.extraction.discount),
    total: toAmountInput(sample.extraction.total),
    items: sample.extraction.items.map((item, idx) => ({
      key: `${sample.id}-item-${idx}`,
      name: item.name,
      qty: String(item.qty),
      unitPrice: toAmountInput(item.unit_price),
      subtotal: toAmountInput(item.subtotal),
    })),
  };
}

export function DemoReceiptSandbox({ samples }: DemoReceiptSandboxProps) {
  const firstSample = samples[0];
  const [selectedId, setSelectedId] = useState<string>(firstSample?.id ?? "");
  const selectedSample =
    samples.find((s) => s.id === selectedId) ?? firstSample;

  const initial = selectedSample ? buildFormState(selectedSample) : null;

  const [merchant, setMerchant] = useState(initial?.merchant ?? "");
  const [purchaseDate, setPurchaseDate] = useState(initial?.purchaseDate ?? "");
  const [category, setCategory] = useState<ReceiptCategory | "">(
    initial?.category ?? ""
  );
  const [tax, setTax] = useState(initial?.tax ?? "0");
  const [serviceCharge, setServiceCharge] = useState(
    initial?.serviceCharge ?? "0"
  );
  const [discount, setDiscount] = useState(initial?.discount ?? "0");
  const [total, setTotal] = useState(initial?.total ?? "");
  const [items, setItems] = useState<EditableItem[]>(initial?.items ?? []);
  const [zoomed, setZoomed] = useState(false);
  const [showMobilePhoto, setShowMobilePhoto] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedEntries, setSavedEntries] = useState<DemoSavedEntry[]>([]);

  function handleSelectSample(sample: DemoReceiptSample) {
    setSelectedId(sample.id);
    const next = buildFormState(sample);
    setMerchant(next.merchant);
    setPurchaseDate(next.purchaseDate);
    setCategory(next.category);
    setTax(next.tax);
    setServiceCharge(next.serviceCharge);
    setDiscount(next.discount);
    setTotal(next.total);
    setItems(next.items);
    setZoomed(false);
    setSaveMessage(null);
    setSaveError(null);
  }

  function handleAddItem() {
    setItems((prev) => [
      ...prev,
      {
        key: `demo-new-${Date.now()}-${prev.length}`,
        name: "",
        qty: "1",
        unitPrice: "",
        subtotal: "",
      },
    ]);
  }

  function handleRemoveItem(key: string) {
    setItems((prev) => prev.filter((item) => item.key !== key));
  }

  function handleItemChange(
    key: string,
    field: keyof Omit<EditableItem, "key">,
    value: string
  ) {
    setItems((prev) =>
      prev.map((item) => {
        if (item.key !== key) {
          return item;
        }
        const updated = { ...item, [field]: value };
        if (field === "qty" || field === "unitPrice") {
          const parsedQty = Number.parseInt(updated.qty, 10);
          const parsedUnit = parseRupiah(updated.unitPrice);
          if (
            Number.isInteger(parsedQty) &&
            parsedQty >= 1 &&
            parsedUnit !== null
          ) {
            updated.subtotal = String(parsedQty * parsedUnit);
          }
        }
        return updated;
      })
    );
  }

  const parsedItems = useMemo(
    () =>
      items.map((item) => ({
        name: item.name.trim(),
        qty: Number.parseInt(item.qty, 10) || 0,
        unit_price: parseRupiah(item.unitPrice, { allowNegative: true }),
        subtotal: parseRupiah(item.subtotal, { allowNegative: true }),
      })),
    [items]
  );

  const liveWarnings = useMemo(() => {
    const parsedTax = parseRupiah(tax, { allowNegative: true }) ?? 0;
    const parsedService =
      parseRupiah(serviceCharge, { allowNegative: true }) ?? 0;
    const parsedDiscount = parseRupiah(discount, { allowNegative: true }) ?? 0;
    const parsedTotal = parseRupiah(total, { allowNegative: true });
    const computedSubtotal = parsedItems.reduce(
      (sum, item) => sum + (item.subtotal ?? 0),
      0
    );

    return validateReceiptBusinessRules({
      merchant: merchant.trim() || null,
      purchase_date: purchaseDate.trim() || null,
      items: parsedItems,
      subtotal: parsedItems.length > 0 ? computedSubtotal : null,
      tax: parsedTax,
      service_charge: parsedService,
      discount: parsedDiscount,
      total: parsedTotal,
      category: category || null,
    });
  }, [
    merchant,
    purchaseDate,
    category,
    tax,
    serviceCharge,
    discount,
    total,
    parsedItems,
  ]);

  const warningItemIndices = useMemo(() => {
    const indices = new Set<number>();
    for (const warning of liveWarnings) {
      if (typeof warning.item_index === "number") {
        indices.add(warning.item_index);
      }
    }
    return indices;
  }, [liveWarnings]);

  function handleSimulateSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaveMessage(null);
    setSaveError(null);

    const parsedTotal = parseRupiah(total);
    if (!merchant.trim()) {
      setSaveError("Nama toko wajib diisi sebelum menyimpan simulasi.");
      return;
    }
    if (!purchaseDate.trim()) {
      setSaveError("Tanggal belanja wajib diisi sebelum menyimpan simulasi.");
      return;
    }
    if (!category) {
      setSaveError("Pilih kategori pengeluaran terlebih dahulu.");
      return;
    }
    if (parsedTotal === null || parsedTotal < 0) {
      setSaveError("Total belanja harus berupa angka Rupiah yang valid.");
      return;
    }

    const entry: DemoSavedEntry = {
      id: `${selectedId}-${Date.now()}`,
      merchant: merchant.trim(),
      purchaseDate: purchaseDate.trim(),
      category,
      total: parsedTotal,
    };

    setSavedEntries((prev) => [entry, ...prev].slice(0, 5));
    setSaveMessage(
      "Tersimpan di simulasi sesi browser ini (tidak mengubah basis data dan tidak memakai kuota scan)."
    );
  }

  if (!selectedSample) {
    return null;
  }

  const parsedDisplayTotal = parseRupiah(total);
  const lowConfidence = selectedSample.extraction.confidence < 0.6;

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="demo-sample-picker"
        className="rounded-[10px] border border-hairline bg-surface p-5"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2
              id="demo-sample-picker"
              className="text-base font-semibold text-ink"
            >
              Pilih Struk Contoh
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Hasil ekstraksi di bawah di-cache dan tidak memakai kuota scan AI.
            </p>
          </div>
          <span className="rounded-full border border-money bg-money-tint px-2.5 py-0.5 font-mono text-xs text-[#14532D]">
            0 kuota terpakai
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {samples.map((sample) => {
            const isSelected = sample.id === selectedSample.id;
            return (
              <button
                key={sample.id}
                type="button"
                onClick={() => handleSelectSample(sample)}
                aria-pressed={isSelected}
                className={`min-h-[44px] cursor-pointer rounded-[6px] border p-3.5 text-left transition-colors duration-150 ${
                  isSelected
                    ? "border-money bg-money-tint/60"
                    : "border-hairline bg-surface hover:bg-subtle"
                }`}
              >
                <p className="text-sm font-semibold text-ink">{sample.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  {sample.scenario}
                </p>
                <p className="mt-2 font-mono text-xs text-muted tabular-nums">
                  {sample.extraction.total !== null
                    ? formatRupiah(sample.extraction.total)
                    : "-"}{" "}
                  ·{" "}
                  {sample.validationWarnings.length > 0
                    ? `${sample.validationWarnings.length} peringatan`
                    : "Total cocok"}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <section className="rounded-[10px] border border-hairline bg-surface p-4 lg:sticky lg:top-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">
              Foto Struk Contoh
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoomed((prev) => !prev)}
                className="hidden min-h-[44px] cursor-pointer items-center rounded-[6px] border border-control bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 hover:bg-subtle lg:inline-flex"
              >
                {zoomed ? "Zoom 1x" : "Zoom 2x"}
              </button>
              <button
                type="button"
                onClick={() => setShowMobilePhoto((prev) => !prev)}
                aria-expanded={showMobilePhoto}
                className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] border border-control bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 hover:bg-subtle lg:hidden"
              >
                {showMobilePhoto ? "Sembunyikan foto" : "Lihat foto struk"}
              </button>
            </div>
          </div>

          <div
            className={`mt-3 overflow-auto rounded-[6px] border border-hairline bg-subtle p-2 ${
              showMobilePhoto ? "block" : "hidden lg:block"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selectedSample.imageUrl}
              alt={`Struk contoh ${selectedSample.title}`}
              className={`mx-auto rounded-[4px] transition-transform duration-150 ${
                zoomed ? "w-[170%] max-w-none" : "w-full max-w-[360px]"
              }`}
            />
          </div>

          <p className="mt-3 font-mono text-xs text-muted">
            Model: {selectedSample.cachedModel} · Keyakinan:{" "}
            {Math.round(selectedSample.extraction.confidence * 100)}%
          </p>
        </section>

        <section className="rounded-[10px] border border-hairline bg-surface p-5 lg:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-hairline pb-4">
            <div>
              <h2 className="text-base font-semibold text-ink">
                Form Konfirmasi & Koreksi
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Ubah nominal atau tambah item untuk melihat validasi otomatis.
              </p>
            </div>
            <p className="font-mono text-lg font-semibold text-ink tabular-nums">
              {parsedDisplayTotal !== null
                ? formatRupiah(parsedDisplayTotal)
                : "Rp -"}
            </p>
          </div>

          {lowConfidence ? (
            <div
              role="status"
              className="mt-4 rounded-[6px] border border-warn-border bg-warn-bg px-4 py-3 text-sm text-warn-text"
            >
              <p className="font-medium">
                Keyakinan pembacaan rendah (
                {Math.round(selectedSample.extraction.confidence * 100)}%).
              </p>
              <p className="mt-0.5 text-xs">
                Periksa kembali tanggal dan daftar item dengan mencocokkan foto
                struk di samping.
              </p>
            </div>
          ) : null}

          {liveWarnings.length > 0 ? (
            <div
              role="status"
              className="mt-4 rounded-[6px] border border-warn-border bg-warn-bg px-4 py-3 text-sm text-warn-text"
            >
              <p className="font-medium">
                Perlu diperiksa ({liveWarnings.length} peringatan validasi)
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs">
                {liveWarnings.map((warning, idx) => (
                  <li key={`${warning.code}-${idx}`}>{warning.message}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div
              role="status"
              className="mt-4 rounded-[6px] border border-money bg-money-tint px-4 py-3 text-xs font-medium text-[#14532D]"
            >
              Validasi lulus: seluruh field wajib terisi dan total sesuai.
            </div>
          )}

          {saveError ? (
            <div
              role="alert"
              className="mt-4 rounded-[6px] border border-danger-text/30 bg-danger-bg px-4 py-3 text-sm text-danger-text"
            >
              {saveError}
            </div>
          ) : null}

          {saveMessage ? (
            <div
              role="status"
              className="mt-4 rounded-[6px] border border-money bg-money-tint px-4 py-3 text-sm text-[#14532D]"
            >
              {saveMessage}
            </div>
          ) : null}

          <form onSubmit={handleSimulateSave} className="mt-5 space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="demo-merchant"
                  className="flex items-center justify-between text-[13px] font-medium text-muted"
                >
                  <span>Nama Toko</span>
                  {!merchant.trim() ? (
                    <span className="text-xs text-warn-text">
                      Perlu diperiksa
                    </span>
                  ) : null}
                </label>
                <input
                  id="demo-merchant"
                  type="text"
                  value={merchant}
                  onChange={(e) => setMerchant(e.target.value)}
                  className={`min-h-[44px] w-full rounded-[6px] border bg-surface px-3 py-2 text-base text-ink sm:text-sm ${
                    !merchant.trim() ? "border-warn-border" : "border-control"
                  }`}
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="demo-date"
                  className="flex items-center justify-between text-[13px] font-medium text-muted"
                >
                  <span>Tanggal Belanja</span>
                  {!purchaseDate.trim() ? (
                    <span className="text-xs text-warn-text">
                      Perlu diperiksa
                    </span>
                  ) : null}
                </label>
                <input
                  id="demo-date"
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className={`min-h-[44px] w-full rounded-[6px] border bg-surface px-3 py-2 text-base text-ink sm:text-sm ${
                    !purchaseDate.trim()
                      ? "border-warn-border"
                      : "border-control"
                  }`}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="demo-category"
                className="block text-[13px] font-medium text-muted"
              >
                Kategori
              </label>
              <select
                id="demo-category"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as ReceiptCategory | "")
                }
                className="min-h-[44px] w-full rounded-[6px] border border-control bg-surface px-3 py-2 text-base text-ink sm:text-sm"
              >
                <option value="">Pilih kategori</option>
                {RECEIPT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-3 border-t border-hairline pt-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink">
                  Daftar Item ({items.length})
                </h3>
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] border border-control bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 hover:bg-subtle"
                >
                  + Tambah Item
                </button>
              </div>

              <div className="space-y-3">
                {items.map((item, idx) => {
                  const hasRowWarn = warningItemIndices.has(idx);
                  return (
                    <div
                      key={item.key}
                      className={`rounded-[6px] border p-3 ${
                        hasRowWarn
                          ? "border-warn-border bg-warn-bg/40"
                          : "border-hairline bg-canvas/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          aria-label={`Nama item ${idx + 1}`}
                          placeholder="Nama item"
                          value={item.name}
                          onChange={(e) =>
                            handleItemChange(item.key, "name", e.target.value)
                          }
                          className="h-11 flex-1 rounded-[6px] border border-control bg-surface px-3 text-base text-ink sm:text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.key)}
                          aria-label={`Hapus item ${idx + 1}`}
                          className="inline-flex h-11 min-w-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-control bg-surface px-3 text-xs font-medium text-danger-text transition-colors duration-150 hover:bg-danger-bg"
                        >
                          Hapus
                        </button>
                      </div>

                      <div className="mt-2.5 grid grid-cols-[72px_1fr_1fr] gap-2">
                        <div>
                          <label
                            htmlFor={`${item.key}-qty`}
                            className="block text-[11px] font-medium text-muted"
                          >
                            Qty
                          </label>
                          <input
                            id={`${item.key}-qty`}
                            type="number"
                            min={1}
                            value={item.qty}
                            onChange={(e) =>
                              handleItemChange(item.key, "qty", e.target.value)
                            }
                            className="mt-1 h-11 w-full rounded-[6px] border border-control bg-surface px-2.5 text-center font-mono text-base text-ink tabular-nums sm:text-sm"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`${item.key}-unit`}
                            className="block text-[11px] font-medium text-muted"
                          >
                            Harga Satuan
                          </label>
                          <input
                            id={`${item.key}-unit`}
                            type="text"
                            inputMode="numeric"
                            value={item.unitPrice}
                            onChange={(e) =>
                              handleItemChange(
                                item.key,
                                "unitPrice",
                                e.target.value
                              )
                            }
                            className="mt-1 h-11 w-full rounded-[6px] border border-control bg-surface px-2.5 text-right font-mono text-base text-ink tabular-nums sm:text-sm"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`${item.key}-subtotal`}
                            className="block text-[11px] font-medium text-muted"
                          >
                            Subtotal
                          </label>
                          <input
                            id={`${item.key}-subtotal`}
                            type="text"
                            inputMode="numeric"
                            value={item.subtotal}
                            onChange={(e) =>
                              handleItemChange(
                                item.key,
                                "subtotal",
                                e.target.value
                              )
                            }
                            className="mt-1 h-11 w-full rounded-[6px] border border-control bg-surface px-2.5 text-right font-mono text-base text-ink tabular-nums sm:text-sm"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-hairline pt-4 sm:grid-cols-4">
              <div className="space-y-1">
                <label
                  htmlFor="demo-tax"
                  className="block text-[13px] font-medium text-muted"
                >
                  Pajak
                </label>
                <input
                  id="demo-tax"
                  type="text"
                  inputMode="numeric"
                  value={tax}
                  onChange={(e) => setTax(e.target.value)}
                  className="min-h-[44px] w-full rounded-[6px] border border-control bg-surface px-3 py-2 font-mono text-base text-ink tabular-nums sm:text-sm"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="demo-service"
                  className="block text-[13px] font-medium text-muted"
                >
                  Service
                </label>
                <input
                  id="demo-service"
                  type="text"
                  inputMode="numeric"
                  value={serviceCharge}
                  onChange={(e) => setServiceCharge(e.target.value)}
                  className="min-h-[44px] w-full rounded-[6px] border border-control bg-surface px-3 py-2 font-mono text-base text-ink tabular-nums sm:text-sm"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="demo-discount"
                  className="block text-[13px] font-medium text-muted"
                >
                  Diskon
                </label>
                <input
                  id="demo-discount"
                  type="text"
                  inputMode="numeric"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="min-h-[44px] w-full rounded-[6px] border border-control bg-surface px-3 py-2 font-mono text-base text-ink tabular-nums sm:text-sm"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="demo-total"
                  className="block text-[13px] font-medium text-muted"
                >
                  Total (IDR)
                </label>
                <input
                  id="demo-total"
                  type="text"
                  inputMode="numeric"
                  value={total}
                  onChange={(e) => setTotal(e.target.value)}
                  className="min-h-[44px] w-full rounded-[6px] border border-control bg-surface px-3 py-2 font-mono text-base font-semibold text-ink tabular-nums sm:text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-hairline pt-4">
              <button
                type="submit"
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] bg-money px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover"
              >
                Simpan Simulasi
              </button>
              <Link
                href="/register"
                className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
              >
                Buat Akun untuk Scan Struk Asli
              </Link>
            </div>
          </form>
        </section>
      </div>

      {savedEntries.length > 0 ? (
        <section
          aria-labelledby="demo-saved-heading"
          className="rounded-[10px] border border-hairline bg-surface p-5"
        >
          <h2
            id="demo-saved-heading"
            className="text-base font-semibold text-ink"
          >
            Hasil Simulasi Tersimpan (Sesi Browser Ini)
          </h2>
          <ul className="mt-3 divide-y divide-hairline">
            {savedEntries.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">
                    {entry.merchant}
                  </p>
                  <p className="text-xs text-muted">
                    {formatIndonesianDate(entry.purchaseDate)} ·{" "}
                    {entry.category}
                  </p>
                </div>
                <p className="shrink-0 font-mono text-sm font-medium text-ink tabular-nums">
                  {formatRupiah(entry.total)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
