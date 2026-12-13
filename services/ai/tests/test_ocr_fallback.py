import unittest
from app.services.escalation import choose_better_extraction, should_escalate
from app.services.ocr_fallback import parse_ocr_lines_to_receipt


class TestEscalationDecision(unittest.TestCase):
    def test_escalates_on_low_confidence_receipt(self) -> None:
        self.assertTrue(
            should_escalate({"is_receipt": True, "confidence": 0.45}, [], confidence_threshold=0.6)
        )

    def test_escalates_on_total_mismatch_even_with_high_confidence(self) -> None:
        self.assertTrue(
            should_escalate(
                {"is_receipt": True, "confidence": 0.92},
                [{"code": "TOTAL_MISMATCH", "message": "Selisih total"}],
                confidence_threshold=0.6,
            )
        )

    def test_never_escalates_non_receipt(self) -> None:
        self.assertFalse(
            should_escalate(
                {"is_receipt": False, "confidence": 0.1},
                [{"code": "MISSING_FIELD", "message": "Kosong"}],
                confidence_threshold=0.6,
            )
        )

    def test_choose_better_keeps_primary_if_escalated_adds_warnings(self) -> None:
        primary = {"merchant": "Indomaret", "confidence": 0.7}
        escalated = {"merchant": "Indomaret", "confidence": 0.95}
        used_esc, chosen, _ = choose_better_extraction(
            primary,
            [],
            escalated,
            [{"code": "TOTAL_MISMATCH", "message": "Selisih"}],
        )
        self.assertFalse(used_esc)
        self.assertEqual(chosen, primary)

    def test_choose_better_prefers_escalated_when_warnings_reduced(self) -> None:
        primary = {"merchant": None, "confidence": 0.55}
        escalated = {"merchant": "Alfamart", "confidence": 0.88}
        used_esc, chosen, chosen_warnings = choose_better_extraction(
            primary,
            [{"code": "MISSING_FIELD", "message": "Toko kosong"}],
            escalated,
            [],
        )
        self.assertTrue(used_esc)
        self.assertEqual(chosen["merchant"], "Alfamart")
        self.assertEqual(chosen_warnings, [])


class TestOcrRuleParser(unittest.TestCase):
    def test_parses_indonesian_minimarket_receipt(self) -> None:
        lines = [
            "INDOMARET SUDIRMAN 42",
            "JL. JEND. SUDIRMAN NO 42",
            "TGL: 02/12/2026 18:24",
            "SUSU UHT 1L",
            "2 x 18.500 37.000",
            "ROTI TAWAR GANDUM 19.500",
            "SUBTOTAL 56.500",
            "DISKON MEMBER -2.000",
            "TOTAL Rp 54.500",
            "TUNAI 100.000",
            "KEMBALI 45.500",
        ]

        parsed = parse_ocr_lines_to_receipt(lines)
        self.assertTrue(parsed["is_receipt"])
        self.assertEqual(parsed["merchant"], "INDOMARET SUDIRMAN 42")
        self.assertEqual(parsed["date"], "2026-12-02")
        self.assertEqual(parsed["subtotal"], 56500)
        self.assertEqual(parsed["discount"], 2000)
        self.assertEqual(parsed["total"], 54500)
        self.assertEqual(parsed["category"], "Belanja Harian")
        self.assertLessEqual(parsed["confidence"], 0.55)
        self.assertEqual(len(parsed["items"]), 2)
        self.assertEqual(parsed["items"][0]["qty"], 2)
        self.assertEqual(parsed["items"][0]["subtotal"], 37000)
        self.assertEqual(parsed["items"][1]["subtotal"], 19500)

    def test_parses_cafe_receipt_with_tax_and_service_charge(self) -> None:
        lines = [
            "KEDAI KOPI NUSANTARA",
            "03 Des 2026",
            "ES KOPI SUSU 2 x 24.000 48.000",
            "SUBTOTAL 48.000",
            "SERVICE CHARGE 5% 2.400",
            "PAJAK PB1 10% 5.040",
            "GRAND TOTAL 55.440",
        ]

        parsed = parse_ocr_lines_to_receipt(lines)
        self.assertTrue(parsed["is_receipt"])
        self.assertEqual(parsed["merchant"], "KEDAI KOPI NUSANTARA")
        self.assertEqual(parsed["date"], "2026-12-03")
        self.assertEqual(parsed["service_charge"], 2400)
        self.assertEqual(parsed["tax"], 5040)
        self.assertEqual(parsed["total"], 55440)
        self.assertEqual(parsed["category"], "Makanan & Minuman")

    def test_empty_lines_marks_not_receipt(self) -> None:
        parsed = parse_ocr_lines_to_receipt([])
        self.assertFalse(parsed["is_receipt"])
        self.assertIsNone(parsed["total"])


if __name__ == "__main__":
    unittest.main()
