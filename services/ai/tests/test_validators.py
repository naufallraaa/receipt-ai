import unittest
from app.validators.receipt import validate_receipt_business_rules


def _base_receipt() -> dict:
    return {
        "merchant": "Indomaret Kemang",
        "date": "2026-11-28",
        "items": [
            {
                "name": "Aqua 600ml",
                "qty": 2,
                "unit_price": 4000,
                "subtotal": 8000,
            },
            {
                "name": "Roti Tawar",
                "qty": 1,
                "unit_price": 16500,
                "subtotal": 16500,
            },
        ],
        "subtotal": 24500,
        "tax": 0,
        "service_charge": 0,
        "discount": 1500,
        "total": 23000,
        "category": "Belanja Harian",
    }


class TestReceiptBusinessValidator(unittest.TestCase):
    def test_valid_receipt_and_tolerance(self) -> None:
        self.assertEqual(
            validate_receipt_business_rules(
                _base_receipt(), reference_today_wib="2026-12-02"
            ),
            [],
        )

        within_tolerance = _base_receipt()
        within_tolerance["total"] = 23100  # diff == Rp 100
        self.assertEqual(
            validate_receipt_business_rules(
                within_tolerance, reference_today_wib="2026-12-02"
            ),
            [],
        )

    def test_flags_total_and_item_mismatch(self) -> None:
        data = _base_receipt()
        data["items"][0]["subtotal"] = 10000  # 2 * 4000 != 10000
        data["total"] = 23000

        warnings = validate_receipt_business_rules(
            data, reference_today_wib="2026-12-02"
        )
        codes = [w["code"] for w in warnings]
        self.assertIn("ITEM_SUBTOTAL_MISMATCH", codes)
        self.assertIn("SUBTOTAL_MISMATCH", codes)
        self.assertIn("TOTAL_MISMATCH", codes)

    def test_flags_future_and_too_old_dates(self) -> None:
        future = _base_receipt()
        future["date"] = "2026-12-03"
        self.assertEqual(
            [
                w["code"]
                for w in validate_receipt_business_rules(
                    future, reference_today_wib="2026-12-02"
                )
            ],
            ["DATE_IN_FUTURE"],
        )

        old = _base_receipt()
        old["date"] = "2020-01-01"
        self.assertEqual(
            [
                w["code"]
                for w in validate_receipt_business_rules(
                    old, reference_today_wib="2026-12-02"
                )
            ],
            ["DATE_TOO_OLD"],
        )

    def test_flags_negative_values_invalid_qty_and_invalid_category(self) -> None:
        bad = _base_receipt()
        bad["tax"] = -500
        bad["items"][0]["qty"] = 0
        bad["category"] = "Kripto"

        codes = [
            w["code"]
            for w in validate_receipt_business_rules(
                bad, reference_today_wib="2026-12-02"
            )
        ]
        self.assertIn("NEGATIVE_AMOUNT", codes)
        self.assertIn("INVALID_QTY", codes)
        self.assertIn("INVALID_CATEGORY", codes)


if __name__ == "__main__":
    unittest.main()
