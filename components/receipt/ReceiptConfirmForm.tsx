"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { RECEIPT_CATEGORIES, type ValidationWarning } from "@/lib/ai/schemas";
import type {
  PotentialDuplicateReceipt,
  ReceiptItemRow,
  ReceiptRow,
} from "@/lib/db/receipts";
import { formatIndonesianDate } from "@/lib/parsers/date";
import { formatRupiah, parseRupiah } from "@/lib/parsers/rupiah";
import { validateReceiptBusinessRules } from "@/lib/validators/receipt";

interface ReceiptConfirmFormProps {
  receipt: ReceiptRow;
  initialItems: ReceiptItemRow[];
  signedUrl: string;
  initialPotentialDuplicate?: PotentialDuplicateReceipt | null;
}

interface EditableItem {
  localId: string;
  name: string;
  qty: string;
  unitPrice: string;
  subtotal: string;
}

interface ApiErrorPayload {
  potentialDuplicate?: PotentialDuplicateReceipt | null;
  error?: {
    code?: string;
    message?: string;
    details?: {
      errors?: string[];
    };
  };
}

function toInitialString(value: number | null): string {
  return value === null ? "" : String(value);
}

function parseFieldAmount(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  return parseRupiah(trimmed, { allowNegative: true });
}

function parseChargeOrZero(raw: string): number {
  const parsed = parseFieldAmount(raw);
  return parsed === null ? 0 : parsed;
}

export function ReceiptConfirmForm({
  receipt,
  initialItems,
  signedUrl,
  initialPotentialDuplicate = null,
}: ReceiptConfirmFormProps) {
  const router = useRouter();
  const nextItemSeqRef = useRef(initialItems.length + 1);
  const cancelTriggerRef = useRef<HTMLButtonElement>(null);
  const modalConfirmBtnRef = useRef<HTMLButtonElement>(null);

  const [potentialDuplicate, setPotentialDuplicate] =
    useState<PotentialDuplicateReceipt | null>(initialPotentialDuplicate);

  const [merchant, setMerchant] = useState(receipt.merchant ?? "");
  const [purchaseDate, setPurchaseDate] = useState(receipt.purchase_date ?? "");
  const [category, setCategory] = useState<string>(receipt.category ?? "");
  const [items, setItems] = useState<EditableItem[]>(() =>
    initialItems.map((item, idx) => ({
      localId: item.id || `item-${idx}`,
      name: item.name,
      qty: String(item.qty),
      unitPrice: toInitialString(item.unit_price),
      subtotal: toInitialString(item.subtotal),
    }))
  );
  const [subtotal, setSubtotal] = useState(toInitialString(receipt.subtotal));
  const [tax, setTax] = useState(String(receipt.tax));
  const [serviceCharge, setServiceCharge] = useState(
    String(receipt.service_charge)
  );
  const [discount, setDiscount] = useState(String(receipt.discount));
  const [total, setTotal] = useState(toInitialString(receipt.total));

  const [showMobilePhoto, setShowMobilePhoto] = useState(true);
  const [zoomed, setZoomed] = useState(false);
  const [submittingMode, setSubmittingMode] = useState<
    "confirm" | "draft" | "delete" | null
  >(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<{
    title: string;
    messages: string[];
  } | null>(null);
  const [showCancelModal, setShowCancelModal] = useState(false);

  const formHeadingId = useId();
  const modalTitleId = useId();

  useEffect(() => {
    if (!showCancelModal) {
      return;
    }

    modalConfirmBtnRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && submittingMode !== "delete") {
        setShowCancelModal(false);
        cancelTriggerRef.current?.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showCancelModal, submittingMode]);

  const initialExternalWarnings = useMemo<ValidationWarning[]>(() => {
    return receipt.validation_warnings.filter((warning) =>
      [
        "LOW_CONFIDENCE",
        "AI_QUOTA_EXCEEDED",
        "AI_SERVICE_UNAVAILABLE",
        "INVALID_AI_OUTPUT",
      ].includes(warning.code)
    );
  }, [receipt.validation_warnings]);

  const learnedCategoryNotice = useMemo<ValidationWarning | null>(() => {
    return (
      receipt.validation_warnings.find(
        (warning) => warning.code === "CATEGORY_LEARNED"
      ) ?? null
    );
  }, [receipt.validation_warnings]);

  const parsedItemsForValidation = useMemo(() => {
    return items.map((item) => {
      const qtyNum = Number.parseInt(item.qty, 10);
      return {
        name: item.name.trim() || "Item",
        qty: Number.isFinite(qtyNum) ? qtyNum : 0,
        unit_price: parseFieldAmount(item.unitPrice),
        subtotal: parseFieldAmount(item.subtotal),
      };
    });
  }, [items]);

  const liveWarnings = useMemo(() => {
    return validateReceiptBusinessRules({
      merchant: merchant.trim() || null,
      purchase_date: purchaseDate.trim() || null,
      items: parsedItemsForValidation,
      subtotal: parseFieldAmount(subtotal),
      tax: parseChargeOrZero(tax),
      service_charge: parseChargeOrZero(serviceCharge),
      discount: parseChargeOrZero(discount),
      total: parseFieldAmount(total),
      category: category || null,
    });
  }, [
    merchant,
    purchaseDate,
    parsedItemsForValidation,
    subtotal,
    tax,
    serviceCharge,
    discount,
    total,
    category,
  ]);

  const itemWarningsByIndex = useMemo(() => {
    const map = new Map<number, string[]>();
    for (const warning of liveWarnings) {
      if (typeof warning.item_index === "number") {
        const list = map.get(warning.item_index) ?? [];
        list.push(warning.message);
        map.set(warning.item_index, list);
      }
    }
    return map;
  }, [liveWarnings]);

  const calculationSummary = useMemo(() => {
    const itemsTotal = parsedItemsForValidation.reduce<number | null>(
      (acc, item) => {
        if (acc === null || item.subtotal === null) {
          return null;
        }
        return acc + item.subtotal;
      },
      items.length > 0 ? 0 : null
    );
    const parsedSub = parseFieldAmount(subtotal);
    const baseSub = itemsTotal ?? parsedSub;
    const expectedTotal =
      baseSub !== null
        ? baseSub +
          parseChargeOrZero(tax) +
          parseChargeOrZero(serviceCharge) -
          parseChargeOrZero(discount)
        : null;
    const parsedTotal = parseFieldAmount(total);
    const diff =
      expectedTotal !== null && parsedTotal !== null
        ? Math.abs(expectedTotal - parsedTotal)
        : null;

    return { itemsTotal, expectedTotal, parsedTotal, diff };
  }, [
    parsedItemsForValidation,
    items.length,
    subtotal,
    tax,
    serviceCharge,
    discount,
    total,
  ]);

  function handleAddItem() {
    const seq = nextItemSeqRef.current;
    nextItemSeqRef.current += 1;
    setItems((prev) => [
      ...prev,
      {
        localId: `new-item-${seq}`,
        name: "",
        qty: "1",
        unitPrice: "",
        subtotal: "",
      },
    ]);
  }

  function handleRemoveItem(localId: string) {
    setItems((prev) => prev.filter((item) => item.localId !== localId));
  }

  function handleItemChange(
    localId: string,
    field: "name" | "qty" | "unitPrice" | "subtotal",
    value: string
  ) {
    setItems((prev) =>
      prev.map((item) => {
        if (item.localId !== localId) {
          return item;
        }

        const updated = { ...item, [field]: value };

        if (field === "qty" || field === "unitPrice") {
          const oldQty = Number.parseInt(item.qty, 10);
          const oldPrice = parseFieldAmount(item.unitPrice);
          const oldSubtotal = parseFieldAmount(item.subtotal);
          const wasAutoSynced =
            item.subtotal.trim() === "" ||
            (Number.isInteger(oldQty) &&
              oldQty >= 1 &&
              oldPrice !== null &&
              oldSubtotal === oldQty * oldPrice);

          if (wasAutoSynced) {
            const nextQty = Number.parseInt(updated.qty, 10);
            const nextPrice = parseFieldAmount(updated.unitPrice);
            if (
              Number.isInteger(nextQty) &&
              nextQty >= 1 &&
              nextPrice !== null &&
              nextPrice >= 0
            ) {
              updated.subtotal = String(nextQty * nextPrice);
            }
          }
        }

        return updated;
      })
    );
  }

  function handleFillSubtotalFromItems() {
    if (calculationSummary.itemsTotal === null) {
      return;
    }
    setSubtotal(String(calculationSummary.itemsTotal));
  }

  function buildPayload() {
    return {
      merchant: merchant.trim() || null,
      purchase_date: purchaseDate.trim() || null,
      category: category || null,
      items: items.map((item) => ({
        name: item.name.trim(),
        qty: Number.parseInt(item.qty, 10),
        unit_price: item.unitPrice.trim() || null,
        subtotal: item.subtotal.trim() || null,
      })),
      subtotal: subtotal.trim() || null,
      tax: tax.trim() || "0",
      service_charge: serviceCharge.trim() || "0",
      discount: discount.trim() || "0",
      total: total.trim() || null,
    };
  }

  async function handleSaveDraft() {
    if (submittingMode) {
      return;
    }
    setErrorBanner(null);
    setStatusMessage(null);
    setSubmittingMode("draft");

    try {
      const response = await fetch(`/api/receipts/${receipt.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload()),
      });

      const data = (await response.json()) as ApiErrorPayload;
      if (!response.ok) {
        setErrorBanner({
          title: "Gagal menyimpan draf",
          messages: [
            data.error?.message ?? "Periksa kembali isian formulir Anda.",
          ],
        });
        setSubmittingMode(null);
        return;
      }

      if (data.potentialDuplicate !== undefined) {
        setPotentialDuplicate(data.potentialDuplicate);
      }
      setStatusMessage("Perubahan draf tersimpan.");
      setSubmittingMode(null);
      router.refresh();
    } catch {
      setErrorBanner({
        title: "Koneksi terputus",
        messages: ["Gagal menghubungi server saat menyimpan draf."],
      });
      setSubmittingMode(null);
    }
  }

  async function handleConfirmSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submittingMode) {
      return;
    }

    setErrorBanner(null);
    setStatusMessage(null);
    setSubmittingMode("confirm");

    try {
      const response = await fetch(`/api/receipts/${receipt.id}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload()),
      });

      const data = (await response.json()) as ApiErrorPayload;
      if (!response.ok) {
        const detailedErrors = data.error?.details?.errors;
        setErrorBanner({
          title: "Belum dapat menyimpan pengeluaran",
          messages:
            detailedErrors && detailedErrors.length > 0
              ? detailedErrors
              : [data.error?.message ?? "Periksa kembali data struk Anda."],
        });
        setSubmittingMode(null);
        return;
      }

      router.push("/receipts?saved=1");
      router.refresh();
    } catch {
      setErrorBanner({
        title: "Koneksi terputus",
        messages: [
          "Gagal menghubungi server saat menyimpan pengeluaran. Coba kirim ulang.",
        ],
      });
      setSubmittingMode(null);
    }
  }

  async function handleConfirmDeleteDraft() {
    if (submittingMode) {
      return;
    }

    setErrorBanner(null);
    setSubmittingMode("delete");

    try {
      const response = await fetch(`/api/receipts/${receipt.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const data = (await response.json()) as ApiErrorPayload;
        setShowCancelModal(false);
        setErrorBanner({
          title: "Gagal membatalkan draf",
          messages: [data.error?.message ?? "Silakan coba beberapa saat lagi."],
        });
        setSubmittingMode(null);
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setShowCancelModal(false);
      setErrorBanner({
        title: "Koneksi terputus",
        messages: ["Gagal menghapus draf karena koneksi bermasalah."],
      });
      setSubmittingMode(null);
    }
  }

  const isBusy = submittingMode !== null;
  const merchantNeedsReview = merchant.trim() === "";
  const dateNeedsReview = purchaseDate.trim() === "";
  const categoryNeedsReview = category === "";
  const totalNeedsReview = total.trim() === "";
  const isOcrFallback = receipt.ai_model === "paddleocr-rules";
  const isLowConfidence =
    typeof receipt.ai_confidence === "number" && receipt.ai_confidence < 0.6;

  return (
    <div className="space-y-5">
      {potentialDuplicate ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-warn-border bg-warn-bg px-4 py-3 text-sm text-warn-text"
        >
          <div className="space-y-0.5">
            <p className="font-semibold">
              Kemungkinan struk duplikat terdeteksi
            </p>
            <p className="text-xs sm:text-sm">
              Sudah ada struk terkonfirmasi untuk{" "}
              <span className="font-medium">
                {potentialDuplicate.merchant ?? "toko ini"}
              </span>{" "}
              pada{" "}
              <span className="font-mono">
                {potentialDuplicate.purchase_date
                  ? formatIndonesianDate(potentialDuplicate.purchase_date)
                  : "-"}
              </span>{" "}
              sebesar{" "}
              <span className="font-mono font-semibold tabular-nums">
                {potentialDuplicate.total !== null
                  ? formatRupiah(potentialDuplicate.total)
                  : "-"}
              </span>
              . Periksa sebelum menyimpan agar tidak tercatat ganda.
            </p>
          </div>
          <Link
            href={`/receipts/${potentialDuplicate.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 shrink-0 items-center justify-center rounded-[6px] border border-warn-border bg-surface px-3.5 text-xs font-medium text-warn-text transition-colors duration-150 hover:bg-warn-bg"
          >
            Lihat struk lama
          </Link>
        </div>
      ) : null}

      {isOcrFallback ? (
        <div
          role="status"
          className="rounded-[6px] border border-warn-border bg-warn-bg px-4 py-3 text-sm text-warn-text"
        >
          <p className="font-semibold">
            Dibaca dengan mode cadangan OCR (tanpa AI utama)
          </p>
          <p className="mt-1">
            Layanan AI utama sedang penuh atau tidak tersedia. Periksa kembali
            nama toko, tanggal, daftar item, dan total dengan mencocokkan foto
            struk sebelum menyimpan.
          </p>
        </div>
      ) : isLowConfidence ? (
        <div
          role="status"
          className="rounded-[6px] border border-warn-border bg-warn-bg px-4 py-3 text-sm text-warn-text"
        >
          <p className="font-semibold">
            Tingkat keyakinan pembacaan rendah (
            {Math.round((receipt.ai_confidence ?? 0) * 100)}%)
          </p>
          <p className="mt-1">
            Sebagian teks pada struk kemungkinan kurang jelas. Cocokkan kembali
            field yang ditandai sebelum menyimpan pengeluaran.
          </p>
        </div>
      ) : null}

      {initialExternalWarnings.length > 0 ? (
        <div
          role="status"
          className="rounded-[6px] border border-warn-border bg-warn-bg px-4 py-3 text-sm text-warn-text"
        >
          <p className="font-semibold">Catatan proses pembacaan</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {initialExternalWarnings.map((warning, idx) => (
              <li key={`${warning.code}-${idx}`}>{warning.message}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {liveWarnings.length > 0 ? (
        <div
          role="status"
          className="rounded-[6px] border border-warn-border bg-warn-bg px-4 py-3 text-sm text-warn-text"
        >
          <p className="font-semibold">
            Pemeriksaan otomatis ({liveWarnings.length} catatan)
          </p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {liveWarnings.map((warning, idx) => (
              <li key={`${warning.code}-${warning.field ?? ""}-${idx}`}>
                {warning.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {errorBanner ? (
        <div
          role="alert"
          className="rounded-[6px] border border-danger-border bg-danger-bg px-4 py-3 text-sm text-danger-text"
        >
          <p className="font-semibold">{errorBanner.title}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {errorBanner.messages.map((msg, idx) => (
              <li key={idx}>{msg}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {statusMessage ? (
        <div
          role="status"
          className="rounded-[6px] border border-money bg-money-tint px-4 py-3 text-sm text-[#14532D]"
        >
          {statusMessage}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <section className="rounded-[10px] border border-hairline bg-surface p-4 lg:sticky lg:top-6 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <h2 className="text-sm font-semibold text-ink">Foto Struk</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoomed((prev) => !prev)}
                className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] border border-control bg-surface px-3 text-xs font-medium text-ink hover:bg-subtle"
              >
                {zoomed ? "Zoom 1x" : "Zoom 2x"}
              </button>
              <button
                type="button"
                aria-expanded={showMobilePhoto}
                onClick={() => setShowMobilePhoto((prev) => !prev)}
                className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] border border-control bg-surface px-3 text-xs font-medium text-ink hover:bg-subtle lg:hidden"
              >
                {showMobilePhoto ? "Sembunyikan" : "Lihat foto"}
              </button>
            </div>
          </div>

          <div
            className={
              showMobilePhoto
                ? "overflow-auto rounded-[6px] border border-hairline bg-subtle"
                : "hidden overflow-auto rounded-[6px] border border-hairline bg-subtle lg:block"
            }
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- Signed URL from private Supabase Storage */}
            <img
              src={signedUrl}
              alt="Foto struk belanja yang sedang dikoreksi"
              className={
                zoomed
                  ? "mx-auto w-[180%] max-w-none object-contain"
                  : "mx-auto max-h-[360px] w-full object-contain lg:max-h-[600px]"
              }
            />
          </div>
        </section>

        <form
          onSubmit={(event) => {
            void handleConfirmSubmit(event);
          }}
          aria-labelledby={formHeadingId}
          className="space-y-6 rounded-[10px] border border-hairline bg-surface p-5 sm:p-6 lg:col-span-7"
        >
          <div className="border-b border-hairline pb-4">
            <h2 id={formHeadingId} className="text-base font-semibold text-ink">
              Detail Pengeluaran
            </h2>
            <p className="mt-1 text-xs text-muted">
              Periksa hasil ekstraksi AI, lengkapi bagian yang ditandai perlu
              diperiksa, lalu simpan.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="receipt-merchant"
                  className="text-[13px] font-medium text-muted"
                >
                  Toko / Merchant
                </label>
                {merchantNeedsReview ? (
                  <span className="rounded-full bg-warn-bg px-2.5 py-0.5 text-xs font-medium text-warn-text">
                    Perlu diperiksa
                  </span>
                ) : null}
              </div>
              <input
                id="receipt-merchant"
                type="text"
                value={merchant}
                onChange={(event) => setMerchant(event.target.value)}
                placeholder="Contoh: Indomaret Kemang"
                className={
                  merchantNeedsReview
                    ? "min-h-[44px] w-full rounded-[6px] border border-warn-border bg-surface px-3.5 py-2 text-base text-ink"
                    : "min-h-[44px] w-full rounded-[6px] border border-control bg-surface px-3.5 py-2 text-base text-ink"
                }
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="receipt-date"
                  className="text-[13px] font-medium text-muted"
                >
                  Tanggal Transaksi
                </label>
                {dateNeedsReview ? (
                  <span className="rounded-full bg-warn-bg px-2.5 py-0.5 text-xs font-medium text-warn-text">
                    Perlu diperiksa
                  </span>
                ) : null}
              </div>
              <input
                id="receipt-date"
                type="date"
                value={purchaseDate}
                onChange={(event) => setPurchaseDate(event.target.value)}
                className={
                  dateNeedsReview
                    ? "min-h-[44px] w-full rounded-[6px] border border-warn-border bg-surface px-3.5 py-2 font-mono text-base text-ink"
                    : "min-h-[44px] w-full rounded-[6px] border border-control bg-surface px-3.5 py-2 font-mono text-base text-ink"
                }
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="receipt-category"
                  className="text-[13px] font-medium text-muted"
                >
                  Kategori
                </label>
                {categoryNeedsReview ? (
                  <span className="rounded-full bg-warn-bg px-2.5 py-0.5 text-xs font-medium text-warn-text">
                    Perlu diperiksa
                  </span>
                ) : learnedCategoryNotice && category === receipt.category ? (
                  <span className="rounded-full bg-money-tint px-2.5 py-0.5 text-xs font-medium text-[#14532D]">
                    Dipelajari dari koreksi
                  </span>
                ) : null}
              </div>
              <select
                id="receipt-category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className={
                  categoryNeedsReview
                    ? "min-h-[44px] w-full rounded-[6px] border border-warn-border bg-surface px-3 py-2 text-base text-ink"
                    : "min-h-[44px] w-full rounded-[6px] border border-control bg-surface px-3 py-2 text-base text-ink"
                }
              >
                <option value="">Pilih kategori...</option>
                {RECEIPT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              {learnedCategoryNotice && category === receipt.category ? (
                <p className="text-xs leading-relaxed text-[#14532D]">
                  {learnedCategoryNotice.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-3 border-t border-hairline pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink">
                Daftar Item ({items.length})
              </h3>
              <button
                type="button"
                onClick={handleAddItem}
                className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] border border-control bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:bg-subtle"
              >
                + Tambah Item
              </button>
            </div>

            {items.length === 0 ? (
              <p className="rounded-[6px] border border-hairline bg-subtle px-4 py-3 text-sm text-muted">
                Belum ada baris item. Tekan &quot;+ Tambah Item&quot; jika ingin
                mencatat rincian barang, atau langsung isi Total di bawah.
              </p>
            ) : (
              <div className="space-y-3">
                {items.map((item, index) => {
                  const rowWarnings = itemWarningsByIndex.get(index) ?? [];
                  return (
                    <div
                      key={item.localId}
                      className={
                        rowWarnings.length > 0
                          ? "space-y-3 rounded-[6px] border border-warn-border bg-warn-bg/60 p-3.5"
                          : "space-y-3 rounded-[6px] border border-hairline bg-canvas p-3.5"
                      }
                    >
                      <div className="flex items-end gap-2">
                        <div className="flex-1 space-y-1">
                          <label
                            htmlFor={`item-name-${item.localId}`}
                            className="block text-xs font-medium text-muted"
                          >
                            Nama Item #{index + 1}
                          </label>
                          <input
                            id={`item-name-${item.localId}`}
                            type="text"
                            value={item.name}
                            onChange={(event) =>
                              handleItemChange(
                                item.localId,
                                "name",
                                event.target.value
                              )
                            }
                            placeholder="Nama barang atau menu"
                            className="h-11 w-full rounded-[6px] border border-control bg-surface px-3 text-base text-ink sm:text-sm"
                          />
                        </div>
                        <button
                          type="button"
                          aria-label={`Hapus item ${index + 1}`}
                          onClick={() => handleRemoveItem(item.localId)}
                          className="inline-flex h-11 min-w-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-control bg-surface px-3 text-xs font-medium text-danger-text transition-colors duration-150 hover:bg-danger-bg"
                        >
                          Hapus
                        </button>
                      </div>

                      <div className="grid grid-cols-[72px_1fr_1fr] gap-2.5">
                        <div className="space-y-1">
                          <label
                            htmlFor={`item-qty-${item.localId}`}
                            className="block text-xs font-medium text-muted"
                          >
                            Qty
                          </label>
                          <input
                            id={`item-qty-${item.localId}`}
                            type="number"
                            min={1}
                            step={1}
                            inputMode="numeric"
                            value={item.qty}
                            onChange={(event) =>
                              handleItemChange(
                                item.localId,
                                "qty",
                                event.target.value
                              )
                            }
                            className="min-h-[44px] w-full rounded-[6px] border border-control bg-surface px-2.5 py-2 font-mono text-base text-ink tabular-nums"
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor={`item-price-${item.localId}`}
                            className="block text-xs font-medium text-muted"
                          >
                            Harga (Rp)
                          </label>
                          <input
                            id={`item-price-${item.localId}`}
                            type="text"
                            inputMode="numeric"
                            value={item.unitPrice}
                            onChange={(event) =>
                              handleItemChange(
                                item.localId,
                                "unitPrice",
                                event.target.value
                              )
                            }
                            placeholder="0"
                            className="min-h-[44px] w-full rounded-[6px] border border-control bg-surface px-2.5 py-2 text-right font-mono text-base text-ink tabular-nums"
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor={`item-sub-${item.localId}`}
                            className="block text-xs font-medium text-muted"
                          >
                            Subtotal
                          </label>
                          <input
                            id={`item-sub-${item.localId}`}
                            type="text"
                            inputMode="numeric"
                            value={item.subtotal}
                            onChange={(event) =>
                              handleItemChange(
                                item.localId,
                                "subtotal",
                                event.target.value
                              )
                            }
                            placeholder="0"
                            className="min-h-[44px] w-full rounded-[6px] border border-control bg-surface px-2.5 py-2 text-right font-mono text-base text-ink tabular-nums"
                          />
                        </div>
                      </div>

                      {rowWarnings.length > 0 ? (
                        <p className="text-xs font-medium text-warn-text">
                          {rowWarnings[0]}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-4 border-t border-hairline pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink">
                Ringkasan Nominal (Rupiah)
              </h3>
              {calculationSummary.itemsTotal !== null ? (
                <button
                  type="button"
                  onClick={handleFillSubtotalFromItems}
                  className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] px-2.5 text-xs font-medium text-money hover:bg-money-tint"
                >
                  Samakan subtotal dari item (
                  {formatRupiah(calculationSummary.itemsTotal)})
                </button>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="receipt-subtotal"
                  className="block text-[13px] font-medium text-muted"
                >
                  Subtotal (Rp)
                </label>
                <input
                  id="receipt-subtotal"
                  type="text"
                  inputMode="numeric"
                  value={subtotal}
                  onChange={(event) => setSubtotal(event.target.value)}
                  placeholder="Kosongkan bila tidak tertera"
                  className="min-h-[44px] w-full rounded-[6px] border border-control bg-surface px-3 py-2 text-right font-mono text-base text-ink tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="receipt-tax"
                  className="block text-[13px] font-medium text-muted"
                >
                  Pajak / PB1 (Rp)
                </label>
                <input
                  id="receipt-tax"
                  type="text"
                  inputMode="numeric"
                  value={tax}
                  onChange={(event) => setTax(event.target.value)}
                  className="min-h-[44px] w-full rounded-[6px] border border-control bg-surface px-3 py-2 text-right font-mono text-base text-ink tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="receipt-service"
                  className="block text-[13px] font-medium text-muted"
                >
                  Service Charge (Rp)
                </label>
                <input
                  id="receipt-service"
                  type="text"
                  inputMode="numeric"
                  value={serviceCharge}
                  onChange={(event) => setServiceCharge(event.target.value)}
                  className="min-h-[44px] w-full rounded-[6px] border border-control bg-surface px-3 py-2 text-right font-mono text-base text-ink tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="receipt-discount"
                  className="block text-[13px] font-medium text-muted"
                >
                  Diskon (Rp)
                </label>
                <input
                  id="receipt-discount"
                  type="text"
                  inputMode="numeric"
                  value={discount}
                  onChange={(event) => setDiscount(event.target.value)}
                  className="min-h-[44px] w-full rounded-[6px] border border-control bg-surface px-3 py-2 text-right font-mono text-base text-ink tabular-nums"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="receipt-total"
                    className="text-sm font-semibold text-ink"
                  >
                    Total Akhir (Rp)
                  </label>
                  {totalNeedsReview ? (
                    <span className="rounded-full bg-warn-bg px-2.5 py-0.5 text-xs font-medium text-warn-text">
                      Perlu diperiksa
                    </span>
                  ) : null}
                </div>
                <input
                  id="receipt-total"
                  type="text"
                  inputMode="numeric"
                  value={total}
                  onChange={(event) => setTotal(event.target.value)}
                  placeholder="Contoh: 25.000"
                  className={
                    totalNeedsReview
                      ? "min-h-[44px] w-full rounded-[6px] border border-warn-border bg-surface px-3.5 py-2 text-right font-mono text-lg font-semibold text-ink tabular-nums"
                      : "min-h-[44px] w-full rounded-[6px] border border-control bg-surface px-3.5 py-2 text-right font-mono text-lg font-semibold text-ink tabular-nums"
                  }
                />
              </div>
            </div>

            {calculationSummary.expectedTotal !== null ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-hairline bg-subtle px-3.5 py-2.5 text-xs">
                <span className="text-muted">
                  Hitungan otomatis (item/subtotal + pajak + service - diskon):{" "}
                  <strong className="font-mono text-ink tabular-nums">
                    {formatRupiah(calculationSummary.expectedTotal)}
                  </strong>
                </span>
                {calculationSummary.diff !== null ? (
                  <span
                    className={
                      calculationSummary.diff <= 100
                        ? "font-mono font-medium text-[#14532D] tabular-nums"
                        : "font-mono font-medium text-warn-text tabular-nums"
                    }
                  >
                    {calculationSummary.diff <= 100
                      ? "Sesuai"
                      : `Selisih ${formatRupiah(calculationSummary.diff)}`}
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-3 border-t border-hairline pt-5 sm:flex-row">
            <button
              type="submit"
              disabled={isBusy}
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center rounded-[6px] bg-money px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submittingMode === "confirm"
                ? "Menyimpan pengeluaran..."
                : "Simpan Pengeluaran"}
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                void handleSaveDraft();
              }}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submittingMode === "draft" ? "Menyimpan draf..." : "Simpan Draf"}
            </button>
            <button
              ref={cancelTriggerRef}
              type="button"
              disabled={isBusy}
              onClick={() => setShowCancelModal(true)}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-danger-border bg-surface px-4 py-2.5 text-sm font-medium text-danger-text transition-colors duration-150 hover:bg-danger-bg disabled:cursor-not-allowed disabled:opacity-60"
            >
              Batalkan Draf
            </button>
          </div>
        </form>
      </div>

      {showCancelModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isBusy) {
              setShowCancelModal(false);
              cancelTriggerRef.current?.focus();
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={modalTitleId}
            className="w-full max-w-sm rounded-[10px] border border-hairline bg-surface p-6"
          >
            <h3 id={modalTitleId} className="text-base font-semibold text-ink">
              Batalkan dan hapus draf ini?
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Draf struk beserta foto yang tersimpan di server akan dihapus
              permanen.
            </p>
            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setShowCancelModal(false);
                  cancelTriggerRef.current?.focus();
                }}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-control bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-subtle disabled:opacity-60"
              >
                Kembali Mengedit
              </button>
              <button
                ref={modalConfirmBtnRef}
                type="button"
                disabled={isBusy}
                onClick={() => {
                  void handleConfirmDeleteDraft();
                }}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] bg-danger-border px-4 py-2 text-sm font-medium text-white hover:bg-danger-text disabled:opacity-60"
              >
                {submittingMode === "delete"
                  ? "Menghapus..."
                  : "Ya, Hapus Draf"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
