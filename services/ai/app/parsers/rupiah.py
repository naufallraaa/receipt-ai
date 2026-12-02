import math
import re
from typing import Optional

_ID_GROUPED_RE = re.compile(r"^(\d{1,3}(?:\.\d{3})+)(?:,(\d+))?$")
_ID_PLAIN_RE = re.compile(r"^(\d+)(?:,(\d+))?$")
_EN_GROUPED_RE = re.compile(r"^(\d{1,3}(?:,\d{3})+)(?:\.(\d+))?$")
_DOT_DECIMAL_RE = re.compile(r"^(\d+)\.(\d{1,2}|\d{4,})$")
_PREFIX_RE = re.compile(r"^(?:rp|idr)\.?\s*", re.IGNORECASE)


def _apply_half_down_rounding(int_part: int, frac_digits: str) -> int:
    if not frac_digits:
        return int_part

    first = frac_digits[0]
    if first > "5":
        return int_part + 1
    if first < "5":
        return int_part

    has_non_zero_tail = any(ch != "0" for ch in frac_digits[1:])
    return int_part + 1 if has_non_zero_tail else int_part


def _parse_numeric_token(token: str) -> Optional[tuple[int, str]]:
    match = _ID_GROUPED_RE.match(token)
    if match:
        int_part = int(match.group(1).replace(".", ""))
        return int_part, match.group(2) or ""

    match = _EN_GROUPED_RE.match(token)
    if match:
        int_part = int(match.group(1).replace(",", ""))
        return int_part, match.group(2) or ""

    match = _ID_PLAIN_RE.match(token)
    if match:
        return int(match.group(1)), match.group(2) or ""

    match = _DOT_DECIMAL_RE.match(token)
    if match:
        return int(match.group(1)), match.group(2)

    return None


def parse_rupiah(value: object, *, allow_negative: bool = False) -> Optional[int]:
    """
    Parses Indonesian Rupiah currency strings or numbers into integer Rupiah.
    Uses half-down rounding ("12.500,50" -> 12500) matching lib/parsers/rupiah.ts.
    """
    if isinstance(value, bool):
        return None

    if isinstance(value, (int, float)):
        if isinstance(value, float) and not math.isfinite(value):
            return None
        if value < 0 and not allow_negative:
            return None

        if isinstance(value, int):
            return value

        abs_str = repr(abs(value))
        if "e" in abs_str.lower():
            return None
        parts = abs_str.split(".", 1)
        int_part = int(parts[0])
        frac_digits = parts[1] if len(parts) > 1 else ""
        rounded = _apply_half_down_rounding(int_part, frac_digits)
        if rounded == 0:
            return 0
        return -rounded if value < 0 else rounded

    if not isinstance(value, str):
        return None

    cleaned = value.strip()
    if not cleaned:
        return None

    if cleaned.endswith(",-"):
        cleaned = cleaned[:-2].strip()

    cleaned = _PREFIX_RE.sub("", cleaned).strip()

    is_negative = False
    if cleaned.startswith("-"):
        is_negative = True
        cleaned = cleaned[1:].strip()
    elif cleaned.startswith("+"):
        cleaned = cleaned[1:].strip()

    cleaned = _PREFIX_RE.sub("", cleaned).strip()

    if not cleaned or (is_negative and not allow_negative):
        return None

    parsed = _parse_numeric_token(cleaned)
    if parsed is None:
        return None

    int_part, frac_digits = parsed
    rounded = _apply_half_down_rounding(int_part, frac_digits)
    if rounded == 0:
        return 0
    return -rounded if is_negative else rounded
