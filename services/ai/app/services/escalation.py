"""Pure decision helpers for bounded model escalation (Phase 3.4)."""

from typing import Any

ESCALATION_WARNING_CODES = frozenset(
    {
        "TOTAL_MISMATCH",
        "MISSING_FIELD",
        "ITEM_SUBTOTAL_MISMATCH",
        "DATE_OUT_OF_RANGE",
        "INVALID_DATE",
    }
)


def should_escalate(
    extraction: dict[str, Any],
    warnings: list[dict[str, Any]],
    *,
    confidence_threshold: float = 0.6,
) -> bool:
    """
    Decides whether a primary extraction should be escalated once to the
    stronger model. Non-receipts are never escalated to save quota.
    """
    if not extraction.get("is_receipt", False):
        return False

    confidence = extraction.get("confidence", 0.0)
    if isinstance(confidence, (int, float)) and confidence < confidence_threshold:
        return True

    for warning in warnings:
        if warning.get("code") in ESCALATION_WARNING_CODES:
            return True

    return False


def choose_better_extraction(
    primary: dict[str, Any],
    primary_warnings: list[dict[str, Any]],
    escalated: dict[str, Any],
    escalated_warnings: list[dict[str, Any]],
) -> tuple[bool, dict[str, Any], list[dict[str, Any]]]:
    """
    Compares primary and escalated outputs and keeps whichever has fewer
    serious warnings (tie-broken by total warnings, then higher confidence).
    Returns (used_escalated, chosen_extraction, chosen_warnings).
    """
    primary_serious = sum(
        1 for w in primary_warnings if w.get("code") in ESCALATION_WARNING_CODES
    )
    escalated_serious = sum(
        1 for w in escalated_warnings if w.get("code") in ESCALATION_WARNING_CODES
    )

    if escalated_serious < primary_serious:
        return True, escalated, escalated_warnings
    if escalated_serious > primary_serious:
        return False, primary, primary_warnings

    if len(escalated_warnings) < len(primary_warnings):
        return True, escalated, escalated_warnings
    if len(escalated_warnings) > len(primary_warnings):
        return False, primary, primary_warnings

    primary_conf = float(primary.get("confidence") or 0.0)
    escalated_conf = float(escalated.get("confidence") or 0.0)
    if escalated_conf >= primary_conf:
        return True, escalated, escalated_warnings

    return False, primary, primary_warnings
