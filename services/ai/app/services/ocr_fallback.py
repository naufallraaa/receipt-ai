"""
OCR fallback and deterministic rule-based Indonesian receipt parser (Phase 3.4).

The rule parser uses Python stdlib plus internal Rupiah/date parsers so it stays
fast and testable without heavy ML dependencies. PaddleOCR is imported lazily
only when invoked in an environment that installed the `[ocr]` extra.
"""

import io
import re
from typing import Any, Protocol
from app.parsers.date import parse_receipt_date
from app.parsers.rupiah import parse_rupiah


class OCRFallbackUnavailableError(RuntimeError):
    """Raised when the optional PaddleOCR runtime is not installed or fails."""


class OCRRunnerProtocol(Protocol):
    def extract_text_lines(self, image_bytes: bytes) -> list[str]: ...


class PaddleOCRRunner:
    """Lazy wrapper around PaddleOCR so base containers remain lightweight."""

    def __init__(self, lang: str = "id") -> None:
        self._lang = lang
        self._engine: Any = None

    def _get_engine(self) -> Any:
        if self._engine is not None:
            return self._engine
        try:
            from paddleocr import PaddleOCR  # type: ignore[import-not-found]
        except ImportError as exc:
            raise OCRFallbackUnavailableError(
                "PaddleOCR is not installed in this environment."
            ) from exc

        try:
            self._engine = PaddleOCR(use_angle_cls=True, lang=self._lang, show_log=False)
        except Exception as exc:
            raise OCRFallbackUnavailableError(
                "Failed to initialize PaddleOCR engine."
            ) from exc
        return self._engine

    def extract_text_lines(self, image_bytes: bytes) -> list[str]:
        engine = self._get_engine()
        try:
            import numpy as np  # type: ignore[import-not-found]
            from PIL import Image

            with Image.open(io.BytesIO(image_bytes)) as img:
                rgb_array = np.array(img.convert("RGB"))

            raw_result = engine.ocr(rgb_array, cls=True)
        except Exception as exc:
            raise OCRFallbackUnavailableError("PaddleOCR failed to read image.") from exc

        lines: list[str] = []
        if not isinstance(raw_result, list):
            return lines

        for page in raw_result:
            if not isinstance(page, list):
                continue
            for entry in page:
                if (
                    isinstance(entry, (list, tuple))
                    and len(entry) >= 2
                    and isinstance(entry[1], (list, tuple))
                    and len(entry[1]) >= 1
                ):
                    text = str(entry[1][0]).strip()
                    if text:
                        lines.append(text)
        return lines


_NOISE_MERCHANT_REGEX = re.compile(
    r"^(jl\.?|jalan|telp|npwp|struk|nota|receipt|kasir|cashier|tgl|date|no\.|ref|===|---|\*\*\*)",
    re.IGNORECASE,
)
_DATE_TOKEN_REGEX = re.compile(
    r"(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4})"
)
_TRAILING_AMOUNT_REGEX = re.compile(
    r"(?:rp\.?\s*)?(-?\d{1,3}(?:[.,]\d{3})+(?:,\d{1,2})?|-?\d{3,8})\s*$",
    re.IGNORECASE,
)
_QTY_PRICE_LINE_REGEX = re.compile(
    r"^(\d{1,4})\s*[xX*]\s*(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})*(?:,\d{1,2})?|\d+)(?:\s+(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})*(?:,\d{1,2})?|\d+))?$",
    re.IGNORECASE,
)
_INLINE_ITEM_QTY_REGEX = re.compile(
    r"^(.+?)\s+(\d{1,3})\s*[xX*]\s*(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})*(?:,\d{1,2})?|\d+)\s+(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})*(?:,\d{1,2})?|\d+)$",
    re.IGNORECASE,
)

_SUMMARY_KEYWORDS = (
    "grand total",
    "total bayar",
    "total belanja",
    "total",
    "subtotal",
    "sub total",
    "sub-total",
    "ppn",
    "pb1",
    "pajak",
    "tax",
    "service",
    "svc",
    "diskon",
    "discount",
    "disc",
    "potongan",
    "hemat",
    "tunai",
    "cash",
    "kembali",
    "kembalian",
    "change",
    "qris",
    "debit",
    "kredit",
    "gopay",
    "ovo",
    "dana",
    "bca",
    "mandiri",
)

_CATEGORY_HINTS: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("Belanja Harian", ("indomaret", "alfamart", "alfamidi", "superindo", "hypermart", "lotte", "minimarket")),
    ("Makanan & Minuman", ("kopi", "coffee", "warung", "resto", "restoran", "cafe", "kafe", "bakery", "nasi", "mie", "ayam", "starbucks", "kenangan")),
    ("Transportasi", ("pertamina", "shell", "spbu", "gojek", "grab", "parkir", "tol", "bluebird", "kai")),
    ("Kesehatan", ("apotek", "apotik", "kimia farma", "guardian", "watsons", "klinik", "rumah sakit", "rs ")),
    ("Tagihan & Utilitas", ("pln", "pdam", "indihome", "telkomsel", "xl", "indosat", "listrik", "internet")),
)


def _extract_trailing_rupiah(line: str) -> int | None:
    match = _TRAILING_AMOUNT_REGEX.search(line.strip())
    if not match:
        return None
    raw_value = match.group(1)
    amount = parse_rupiah(raw_value, allow_negative=True)
    if amount is None:
        return None
    return abs(amount)


def _is_summary_line(lower_line: str) -> bool:
    return any(keyword in lower_line for keyword in _SUMMARY_KEYWORDS)


def _guess_category(merchant: str | None, items: list[dict[str, Any]]) -> str | None:
    haystack = " ".join(
        [merchant or "", *(str(item.get("name", "")) for item in items)]
    ).lower()
    for category, keywords in _CATEGORY_HINTS:
        if any(kw in haystack for kw in keywords):
            return category
    return None


def parse_ocr_lines_to_receipt(lines: list[str]) -> dict[str, Any]:
    """
    Converts raw OCR text lines into a ReceiptExtraction-compatible dictionary.
    Conservative by design: leaves uncertain fields as None and caps confidence
    at <= 0.55 so users always verify OCR fallback drafts.
    """
    cleaned_lines = [line.strip() for line in lines if isinstance(line, str) and line.strip()]
    if not cleaned_lines:
        return {
            "is_receipt": False,
            "merchant": None,
            "date": None,
            "items": [],
            "subtotal": None,
            "tax": 0,
            "service_charge": 0,
            "discount": 0,
            "total": None,
            "category": None,
            "confidence": 0.1,
            "notes": "OCR tidak menemukan teks terbaca pada gambar.",
        }

    # 1. Merchant heuristic: first clean alphabetic header line in top 4 lines
    merchant: str | None = None
    for candidate in cleaned_lines[:4]:
        if _NOISE_MERCHANT_REGEX.match(candidate):
            continue
        if sum(ch.isalpha() for ch in candidate) < 3:
            continue
        if _DATE_TOKEN_REGEX.search(candidate):
            continue
        merchant = candidate[:200]
        break

    # 2. Purchase date heuristic
    purchase_date: str | None = None
    for line in cleaned_lines:
        match = _DATE_TOKEN_REGEX.search(line)
        if match:
            parsed = parse_receipt_date(match.group(1))
            if parsed is not None:
                purchase_date = parsed
                break

    # 3. Summary amounts (subtotal, tax, service, discount, total)
    subtotal: int | None = None
    tax = 0
    service_charge = 0
    discount = 0
    total: int | None = None
    first_summary_index = len(cleaned_lines)

    for idx, line in enumerate(cleaned_lines):
        lower = line.lower()
        amount = _extract_trailing_rupiah(line)
        if amount is None:
            continue

        if any(k in lower for k in ("sub total", "subtotal", "sub-total")):
            first_summary_index = min(first_summary_index, idx)
            subtotal = amount
        elif any(k in lower for k in ("ppn", "pb1", "pajak", "tax")):
            first_summary_index = min(first_summary_index, idx)
            tax += amount
        elif any(k in lower for k in ("service", "svc")):
            first_summary_index = min(first_summary_index, idx)
            service_charge += amount
        elif any(k in lower for k in ("diskon", "discount", "disc", "potongan", "hemat")):
            first_summary_index = min(first_summary_index, idx)
            discount += amount
        elif any(k in lower for k in ("grand total", "total bayar", "total belanja")) or (
            "total" in lower
            and "subtotal" not in lower
            and "sub total" not in lower
            and "sub-total" not in lower
            and not any(p in lower for p in ("tunai", "cash", "kembali", "change"))
        ):
            first_summary_index = min(first_summary_index, idx)
            total = amount

    # 4. Line items above the summary section
    items: list[dict[str, Any]] = []
    idx = 0
    while idx < first_summary_index:
        line = cleaned_lines[idx]
        lower = line.lower()

        if (
            line == merchant
            or _NOISE_MERCHANT_REGEX.match(line)
            or _is_summary_line(lower)
            or _DATE_TOKEN_REGEX.search(line)
        ):
            idx += 1
            continue

        # Pattern A: single line "NAME 2 x 18.500 37.000"
        inline_match = _INLINE_ITEM_QTY_REGEX.match(line)
        if inline_match:
            name = inline_match.group(1).strip()
            qty = int(inline_match.group(2))
            unit_price = parse_rupiah(inline_match.group(3))
            item_subtotal = parse_rupiah(inline_match.group(4))
            if name and qty >= 1:
                items.append(
                    {
                        "name": name[:200],
                        "qty": qty,
                        "unit_price": unit_price,
                        "subtotal": item_subtotal,
                    }
                )
            idx += 1
            continue

        # Pattern B: 2-line format (Line 1: item name, Line 2: "2 x 18.500 37.000")
        if idx + 1 < first_summary_index:
            next_qty_match = _QTY_PRICE_LINE_REGEX.match(cleaned_lines[idx + 1])
            if next_qty_match and sum(ch.isalpha() for ch in line) >= 2:
                qty = int(next_qty_match.group(1))
                unit_price = parse_rupiah(next_qty_match.group(2))
                raw_sub = next_qty_match.group(3)
                item_subtotal = (
                    parse_rupiah(raw_sub)
                    if raw_sub
                    else (qty * unit_price if unit_price is not None else None)
                )
                items.append(
                    {
                        "name": line[:200],
                        "qty": max(1, qty),
                        "unit_price": unit_price,
                        "subtotal": item_subtotal,
                    }
                )
                idx += 2
                continue

        # Pattern C: single line "ITEM NAME 19.500"
        trailing_match = _TRAILING_AMOUNT_REGEX.search(line)
        if trailing_match:
            name_part = line[: trailing_match.start()].strip(" -:\t")
            amount = parse_rupiah(trailing_match.group(1))
            if (
                name_part
                and sum(ch.isalpha() for ch in name_part) >= 2
                and amount is not None
                and amount > 0
            ):
                items.append(
                    {
                        "name": name_part[:200],
                        "qty": 1,
                        "unit_price": amount,
                        "subtotal": amount,
                    }
                )

        idx += 1

    has_receipt_signals = bool(total is not None or items or (merchant and purchase_date))
    category = _guess_category(merchant, items)

    score = 0.25
    if merchant:
        score += 0.08
    if purchase_date:
        score += 0.07
    if total is not None:
        score += 0.08
    if items:
        score += 0.07

    confidence = round(min(0.55, score), 2) if has_receipt_signals else 0.15

    return {
        "is_receipt": has_receipt_signals,
        "merchant": merchant,
        "date": purchase_date,
        "items": items[:200],
        "subtotal": subtotal,
        "tax": tax,
        "service_charge": service_charge,
        "discount": discount,
        "total": total,
        "category": category,
        "confidence": confidence,
        "notes": "Diekstrak lewat mode cadangan OCR; periksa item dan total.",
    }
