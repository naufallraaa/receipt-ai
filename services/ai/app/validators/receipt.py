import calendar
from datetime import date, datetime, timedelta, timezone
from typing import Any, Mapping, Optional, Sequence
from app.parsers.date import parse_receipt_date

TOTAL_TOLERANCE_RUPIAH = 100
MAX_RECEIPT_AGE_YEARS = 5
WIB_TIMEZONE = timezone(timedelta(hours=7))

RECEIPT_CATEGORIES: tuple[str, ...] = (
    "Makanan & Minuman",
    "Belanja Harian",
    "Transportasi",
    "Kesehatan",
    "Hiburan",
    "Tagihan & Utilitas",
    "Pendidikan",
    "Belanja Online/Fashion",
    "Lainnya",
)


def get_today_wib_iso(now: Optional[datetime] = None) -> str:
    current = now.astimezone(WIB_TIMEZONE) if now else datetime.now(WIB_TIMEZONE)
    return current.date().isoformat()


def _format_rupiah(amount: int) -> str:
    formatted = f"{abs(amount):,}".replace(",", ".")
    return f"-Rp {formatted}" if amount < 0 else f"Rp {formatted}"


def _subtract_years_iso(iso_date: str, years: int) -> str:
    parsed = date.fromisoformat(iso_date)
    target_year = parsed.year - years
    max_day = calendar.monthrange(target_year, parsed.month)[1]
    return date(target_year, parsed.month, min(parsed.day, max_day)).isoformat()


def _dedupe_warnings(warnings: list[dict[str, Any]]) -> list[dict[str, Any]]:
    seen: set[tuple[str, str, str]] = set()
    result: list[dict[str, Any]] = []
    for warning in warnings:
        key = (
            str(warning.get("code", "")),
            str(warning.get("field") or ""),
            "" if warning.get("item_index") is None else str(warning.get("item_index")),
        )
        if key not in seen:
            seen.add(key)
            result.append(warning)
    return result


def validate_receipt_business_rules(
    receipt_data: Mapping[str, Any],
    *,
    reference_today_wib: Optional[str] = None,
) -> list[dict[str, Any]]:
    """
    Runs FR-13, FR-17, FR-18, FR-19, FR-20 business checks on extracted receipt data.
    Mirrors lib/validators/receipt.ts exactly.
    """
    warnings: list[dict[str, Any]] = []
    today_wib = reference_today_wib or get_today_wib_iso()
    min_allowed_date = _subtract_years_iso(today_wib, MAX_RECEIPT_AGE_YEARS)

    merchant = receipt_data.get("merchant")
    purchase_date = receipt_data.get("date")
    if purchase_date is None and "purchase_date" in receipt_data:
        purchase_date = receipt_data.get("purchase_date")
    items: Sequence[Mapping[str, Any]] = receipt_data.get("items") or []
    subtotal = receipt_data.get("subtotal")
    tax = receipt_data.get("tax") or 0
    service_charge = receipt_data.get("service_charge") or 0
    discount = receipt_data.get("discount") or 0
    total = receipt_data.get("total")
    category = receipt_data.get("category")

    if not isinstance(merchant, str) or not merchant.strip():
        warnings.append(
            {
                "code": "MISSING_FIELD",
                "field": "merchant",
                "message": "Nama toko belum terisi. Periksa dan lengkapi nama toko.",
            }
        )

    if not purchase_date:
        warnings.append(
            {
                "code": "MISSING_FIELD",
                "field": "purchase_date",
                "message": "Tanggal transaksi belum terbaca. Periksa kembali tanggal struk.",
            }
        )
    else:
        normalized_date = parse_receipt_date(purchase_date)
        if not normalized_date:
            warnings.append(
                {
                    "code": "INVALID_DATE",
                    "field": "purchase_date",
                    "message": "Format tanggal tidak valid.",
                }
            )
        elif normalized_date > today_wib:
            warnings.append(
                {
                    "code": "DATE_IN_FUTURE",
                    "field": "purchase_date",
                    "message": "Tanggal struk tidak boleh berada di masa depan.",
                }
            )
        elif normalized_date < min_allowed_date:
            warnings.append(
                {
                    "code": "DATE_TOO_OLD",
                    "field": "purchase_date",
                    "message": (
                        f"Tanggal struk lebih dari {MAX_RECEIPT_AGE_YEARS} tahun yang lalu. "
                        "Pastikan tahun sudah benar."
                    ),
                }
            )

    if total is None:
        warnings.append(
            {
                "code": "MISSING_FIELD",
                "field": "total",
                "message": "Nominal total belum terbaca. Periksa total akhir pada struk.",
            }
        )

    if not category:
        warnings.append(
            {
                "code": "MISSING_FIELD",
                "field": "category",
                "message": "Kategori belum dipilih.",
            }
        )
    elif category not in RECEIPT_CATEGORIES:
        warnings.append(
            {
                "code": "INVALID_CATEGORY",
                "field": "category",
                "message": "Kategori harus dipilih dari daftar yang tersedia.",
            }
        )

    monetary_fields = (
        ("subtotal", "Subtotal", subtotal),
        ("tax", "Pajak", tax),
        ("service_charge", "Service charge", service_charge),
        ("discount", "Diskon", discount),
        ("total", "Total", total),
    )
    for key, label, value in monetary_fields:
        if isinstance(value, int) and value < 0:
            warnings.append(
                {
                    "code": "NEGATIVE_AMOUNT",
                    "field": key,
                    "actual": value,
                    "message": f"{label} tidak boleh bernilai negatif.",
                }
            )

    items_sum: Optional[int] = 0 if len(items) > 0 else None
    for index, item in enumerate(items):
        name = str(item.get("name") or f"Item #{index + 1}")
        qty = item.get("qty")
        unit_price = item.get("unit_price")
        item_subtotal = item.get("subtotal")

        valid_qty = isinstance(qty, int) and not isinstance(qty, bool) and qty >= 1
        if not valid_qty:
            warnings.append(
                {
                    "code": "INVALID_QTY",
                    "field": "items",
                    "item_index": index,
                    "message": f'Qty untuk "{name}" harus bilangan bulat minimal 1.',
                }
            )

        if (isinstance(unit_price, int) and unit_price < 0) or (
            isinstance(item_subtotal, int) and item_subtotal < 0
        ):
            warnings.append(
                {
                    "code": "NEGATIVE_AMOUNT",
                    "field": "items",
                    "item_index": index,
                    "message": f'Harga item "{name}" tidak boleh bernilai negatif.',
                }
            )

        if not isinstance(item_subtotal, int) or item_subtotal < 0:
            items_sum = None
        elif items_sum is not None:
            items_sum += item_subtotal

        if (
            valid_qty
            and isinstance(unit_price, int)
            and unit_price >= 0
            and isinstance(item_subtotal, int)
            and item_subtotal >= 0
        ):
            expected_item = qty * unit_price
            diff = abs(expected_item - item_subtotal)
            if diff > TOTAL_TOLERANCE_RUPIAH:
                warnings.append(
                    {
                        "code": "ITEM_SUBTOTAL_MISMATCH",
                        "field": "items",
                        "item_index": index,
                        "expected": expected_item,
                        "actual": item_subtotal,
                        "difference": diff,
                        "message": (
                            f'Subtotal "{name}" ({_format_rupiah(item_subtotal)}) '
                            f"berbeda {_format_rupiah(diff)} dari {qty} x {_format_rupiah(unit_price)}."
                        ),
                    }
                )

    if (
        items_sum is not None
        and isinstance(subtotal, int)
        and subtotal >= 0
        and abs(items_sum - subtotal) > TOTAL_TOLERANCE_RUPIAH
    ):
        diff = abs(items_sum - subtotal)
        warnings.append(
            {
                "code": "SUBTOTAL_MISMATCH",
                "field": "subtotal",
                "expected": items_sum,
                "actual": subtotal,
                "difference": diff,
                "message": (
                    f"Jumlah item ({_format_rupiah(items_sum)}) berbeda "
                    f"{_format_rupiah(diff)} dari subtotal struk ({_format_rupiah(subtotal)})."
                ),
            }
        )

    base_subtotal = (
        items_sum
        if items_sum is not None
        else (subtotal if isinstance(subtotal, int) and subtotal >= 0 else None)
    )
    if (
        base_subtotal is not None
        and isinstance(total, int)
        and total >= 0
        and isinstance(tax, int)
        and tax >= 0
        and isinstance(service_charge, int)
        and service_charge >= 0
        and isinstance(discount, int)
        and discount >= 0
    ):
        expected_total = base_subtotal + tax + service_charge - discount
        diff = abs(expected_total - total)
        if diff > TOTAL_TOLERANCE_RUPIAH:
            warnings.append(
                {
                    "code": "TOTAL_MISMATCH",
                    "field": "total",
                    "expected": expected_total,
                    "actual": total,
                    "difference": diff,
                    "message": (
                        f"Perhitungan item + pajak + service - diskon ({_format_rupiah(expected_total)}) "
                        f"berbeda {_format_rupiah(diff)} dari total struk ({_format_rupiah(total)})."
                    ),
                }
            )

    return _dedupe_warnings(warnings)
