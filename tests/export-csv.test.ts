import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildReceiptsCsv,
  sanitizeCsvCell,
  type ExportReceiptRow,
} from "@/lib/export/csv";

const mockGetAuthenticatedUser = vi.fn();
const mockHasSupabaseConfig = vi.fn();
const mockCreateSupabaseServerClient = vi.fn();
const mockListReceiptsForExport = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  getAuthenticatedUser: () => mockGetAuthenticatedUser(),
}));

vi.mock("@/lib/supabase/config", () => ({
  hasSupabasePublicConfig: () => mockHasSupabaseConfig(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () => mockCreateSupabaseServerClient(),
}));

vi.mock("@/lib/export/csv", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/export/csv")>();
  return {
    ...actual,
    listReceiptsForExport: (...args: unknown[]) =>
      mockListReceiptsForExport(...args),
  };
});

describe("CSV sanitization and serialization", () => {
  it("neutralizes spreadsheet formula prefixes (=, +, -, @, tab, CR)", () => {
    expect(sanitizeCsvCell("=SUM(A1:A5)")).toBe("'=SUM(A1:A5)");
    expect(sanitizeCsvCell("+1+1")).toBe("'+1+1");
    expect(sanitizeCsvCell("-2+3")).toBe("'-2+3");
    expect(sanitizeCsvCell("@cmd")).toBe("'@cmd");
    expect(sanitizeCsvCell("\tcmd")).toBe("'\tcmd");
    expect(sanitizeCsvCell("\rcmd")).toBe(`"'\rcmd"`);
  });

  it("quotes cells containing commas, quotes, or newlines per RFC 4180", () => {
    expect(sanitizeCsvCell('Kopi "Enak", Cabang 1')).toBe(
      '"Kopi ""Enak"", Cabang 1"'
    );
    expect(sanitizeCsvCell("Baris 1\nBaris 2")).toBe('"Baris 1\nBaris 2"');
  });

  it("builds UTF-8 BOM CSV with sanitized merchant and integer Rupiah amounts", () => {
    const rows: ExportReceiptRow[] = [
      {
        purchase_date: "2026-12-03",
        merchant: '=HYPERLINK("http://evil")',
        category: "Makanan & Minuman",
        subtotal: 25000,
        tax: 2500,
        service_charge: 0,
        discount: 0,
        total: 27500,
        status: "confirmed",
      },
    ];

    const csv = buildReceiptsCsv(rows);
    expect(csv.startsWith("\uFEFFTanggal,Merchant,Kategori,")).toBe(true);
    expect(csv).toContain(
      `2026-12-03,"'=HYPERLINK(""http://evil"")",Makanan & Minuman,25000,2500,0,0,27500,Terkonfirmasi`
    );
  });
});

describe("GET /api/export/csv", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHasSupabaseConfig.mockReturnValue(true);
    mockCreateSupabaseServerClient.mockResolvedValue({});
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetAuthenticatedUser.mockResolvedValue(null);
    const { GET } = await import("@/app/api/export/csv/route");
    const response = await GET(
      new NextRequest("http://localhost:3000/api/export/csv")
    );
    expect(response.status).toBe(401);
  });

  it("returns downloadable CSV with attachment header for authenticated user", async () => {
    mockGetAuthenticatedUser.mockResolvedValue({ id: "user-1" });
    mockListReceiptsForExport.mockResolvedValue([
      {
        purchase_date: "2026-12-04",
        merchant: "Indomaret",
        category: "Belanja Harian",
        subtotal: 12500,
        tax: 0,
        service_charge: 0,
        discount: 0,
        total: 12500,
        status: "confirmed",
      },
    ]);

    const { GET } = await import("@/app/api/export/csv/route");
    const response = await GET(
      new NextRequest(
        "http://localhost:3000/api/export/csv?from=2026-12-01&to=2026-12-04&q=Indomaret"
      )
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "text/csv; charset=utf-8"
    );
    expect(response.headers.get("Content-Disposition")).toMatch(
      /^attachment; filename="receiptai-pengeluaran-\d{4}-\d{2}-\d{2}\.csv"$/
    );

    const text = await response.text();
    expect(text).toContain("Indomaret,Belanja Harian,12500,0,0,0,12500");
  });
});
