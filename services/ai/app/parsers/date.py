from datetime import date as calendar_date
import re
from typing import Optional

MONTH_MAP: dict[str, int] = {
    "jan": 1,
    "januari": 1,
    "january": 1,
    "feb": 2,
    "februari": 2,
    "february": 2,
    "peb": 2,
    "mar": 3,
    "maret": 3,
    "march": 3,
    "apr": 4,
    "april": 4,
    "mei": 5,
    "may": 5,
    "jun": 6,
    "juni": 6,
    "june": 6,
    "jul": 7,
    "juli": 7,
    "july": 7,
    "agu": 8,
    "agt": 8,
    "agustus": 8,
    "aug": 8,
    "august": 8,
    "sep": 9,
    "sept": 9,
    "september": 9,
    "okt": 10,
    "oktober": 10,
    "oct": 10,
    "october": 10,
    "nov": 11,
    "nop": 11,
    "november": 11,
    "des": 12,
    "desember": 12,
    "dec": 12,
    "december": 12,
}

_ISO_RE = re.compile(r"^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$")
_YMD_SLASH_RE = re.compile(r"^(\d{4})/(\d{1,2})/(\d{1,2})(?:\s.*)?$")
_DMY_NUMERIC_RE = re.compile(r"^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})(?:\s.*)?$")
_TEXT_MONTH_RE = re.compile(r"^(\d{1,2})[\s-]+([A-Za-z]+),?[\s-]+(\d{2}|\d{4})(?:\s.*)?$")


def _expand_two_digit_year(year: int) -> int:
    return 2000 + year if year <= 69 else 1900 + year


def _build_validated_iso_date(year: int, month: int, day: int) -> Optional[str]:
    if year < 1900 or year > 2100:
        return None
    try:
        valid = calendar_date(year, month, day)
    except ValueError:
        return None
    return valid.isoformat()


def parse_receipt_date(value: object) -> Optional[str]:
    """
    Parses common Indonesian and ISO receipt date formats into ISO YYYY-MM-DD.
    Returns None for empty or invalid calendar dates.
    """
    if not isinstance(value, str):
        return None

    trimmed = value.strip()
    if not trimmed:
        return None

    match = _ISO_RE.match(trimmed)
    if match:
        return _build_validated_iso_date(
            int(match.group(1)), int(match.group(2)), int(match.group(3))
        )

    match = _YMD_SLASH_RE.match(trimmed)
    if match:
        return _build_validated_iso_date(
            int(match.group(1)), int(match.group(2)), int(match.group(3))
        )

    match = _DMY_NUMERIC_RE.match(trimmed)
    if match:
        day = int(match.group(1))
        month = int(match.group(2))
        raw_year = match.group(3)
        year = _expand_two_digit_year(int(raw_year)) if len(raw_year) == 2 else int(raw_year)
        return _build_validated_iso_date(year, month, day)

    match = _TEXT_MONTH_RE.match(trimmed)
    if match:
        day = int(match.group(1))
        month = MONTH_MAP.get(match.group(2).lower())
        if month is None:
            return None
        raw_year = match.group(3)
        year = _expand_two_digit_year(int(raw_year)) if len(raw_year) == 2 else int(raw_year)
        return _build_validated_iso_date(year, month, day)

    return None
