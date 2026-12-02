import unittest
from app.parsers.date import parse_receipt_date
from app.parsers.rupiah import parse_rupiah


class TestRupiahParser(unittest.TestCase):
    def test_indonesian_formats(self) -> None:
        self.assertEqual(parse_rupiah("12.500"), 12500)
        self.assertEqual(parse_rupiah("1.250.000"), 1250000)
        self.assertEqual(parse_rupiah("12.500,50"), 12500)
        self.assertEqual(parse_rupiah("12.500,51"), 12501)
        self.assertEqual(parse_rupiah("12.500,75"), 12501)
        self.assertEqual(parse_rupiah("Rp12.500"), 12500)
        self.assertEqual(parse_rupiah("Rp 12.500,-"), 12500)
        self.assertEqual(parse_rupiah("IDR 25.000"), 25000)
        self.assertEqual(parse_rupiah("12500"), 12500)
        self.assertEqual(parse_rupiah("12,500"), 12500)
        self.assertEqual(parse_rupiah("1,250,000.50"), 1250000)
        self.assertEqual(parse_rupiah("0"), 0)

    def test_invalid_and_negative_inputs(self) -> None:
        self.assertIsNone(parse_rupiah(""))
        self.assertIsNone(parse_rupiah("   "))
        self.assertIsNone(parse_rupiah("huruf acak"))
        self.assertIsNone(parse_rupiah("Rp"))
        self.assertIsNone(parse_rupiah("-5.000"))
        self.assertEqual(parse_rupiah("-5.000", allow_negative=True), -5000)


class TestDateParser(unittest.TestCase):
    def test_valid_indonesian_and_iso_dates(self) -> None:
        self.assertEqual(parse_receipt_date("2026-11-28"), "2026-11-28")
        self.assertEqual(
            parse_receipt_date("2026-11-28T14:30:00+07:00"), "2026-11-28"
        )
        self.assertEqual(parse_receipt_date("28/11/2026"), "2026-11-28")
        self.assertEqual(parse_receipt_date("28-11-2026"), "2026-11-28")
        self.assertEqual(parse_receipt_date("28.11.2026"), "2026-11-28")
        self.assertEqual(parse_receipt_date("28/11/26"), "2026-11-28")
        self.assertEqual(parse_receipt_date("2026/11/28"), "2026-11-28")
        self.assertEqual(parse_receipt_date("1 Agu 2026"), "2026-08-01")
        self.assertEqual(parse_receipt_date("17 Agustus 2026"), "2026-08-17")
        self.assertEqual(parse_receipt_date("05 Okt 2026 10:15"), "2026-10-05")
        self.assertEqual(parse_receipt_date("12 Des 2026"), "2026-12-12")
        self.assertEqual(parse_receipt_date("2 Mei 2026"), "2026-05-02")

    def test_invalid_dates(self) -> None:
        self.assertIsNone(parse_receipt_date(""))
        self.assertIsNone(parse_receipt_date("30/02/2026"))
        self.assertIsNone(parse_receipt_date("31/04/2026"))
        self.assertIsNone(parse_receipt_date("99/99/2026"))
        self.assertIsNone(parse_receipt_date("kemarin sore"))


if __name__ == "__main__":
    unittest.main()
