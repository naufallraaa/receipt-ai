import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  findPotentialDuplicateReceipt,
  normalizeMerchantForMatch,
  type ReceiptItemRow,
  type ReceiptRow,
} from "@/lib/db/receipts";

const VALID_RECEIPT_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "user-123";

const mockRequireApiUser = vi.fn();
const mockGetDetail = vi.fn();
const mockUpdateReceipt = vi.fn();
const mockConfirmReceipt = vi.fn();
const mockDeleteReceipt = vi.fn();
const mockCreateSignedUrl = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  requireApiUser: () => mockRequireApiUser(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({})),
}));

vi.mock("@/lib/storage/receipts", () => ({
  createReceiptSignedUrl: (...args: unknown[]) => mockCreateSignedUrl(...args),
  deleteReceiptImage: vi.fn(),
}));

vi.mock("@/lib/db/receipts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/receipts")>();
  return {
    ...actual,
    getReceiptDetailForUser: (...args: unknown[]) => mockGetDetail(...args),
    updateReceiptForUser: (...args: unknown[]) => mockUpdateReceipt(...args),
    confirmReceiptForUser: (...args: unknown[]) => mockConfirmReceipt(...args),
    deleteReceiptForUser: (...args: unknown[]) => mockDeleteReceipt(...args),
  };
});

import { POST as confirmPost } from "@/app/api/receipts/[id]/confirm/route";
import {
  DELETE as receiptDelete,
  GET as receiptGet,
  PATCH as receiptPatch,
} from "@/app/api/receipts/[id]/route";
import { getConfirmBlockingErrors } from "@/lib/receipts/schemas";

function makeSampleReceipt(overrides: Partial<ReceiptRow> = {}): ReceiptRow {
  return {
    id: VALID_RECEIPT_ID,
    user_id: USER_ID,
    merchant: "Indomaret",
    purchase_date: "2026-11-28",
    subtotal: 8000,
    tax: 0,
    service_charge: 0,
    discount: 0,
    total: 8000,
    category: "Makanan & Minuman",
    image_path: `${USER_ID}/struk.jpg`,
    image_hash: "a".repeat(64),
    status: "draft",
    ai_model: "gemini-2.5-flash-lite",
    ai_confidence: 0.92,
    ai_raw_json: { merchant: "Indomaret", total: 8000 },
    validation_warnings: [],
    created_at: "2026-11-28T10:00:00Z",
    confirmed_at: null,
    ...overrides,
  };
}

function makeSampleItems(): ReceiptItemRow[] {
  return [
    {
      id: "item-1",
      receipt_id: VALID_RECEIPT_ID,
      name: "Aqua 600ml",
      qty: 2,
      unit_price: 4000,
      subtotal: 8000,
      position: 0,
    },
  ];
}

describe("Receipt [id] GET, PATCH, DELETE, and confirm routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireApiUser.mockResolvedValue({
      user: { id: USER_ID, email: "rani@example.com" },
      errorResponse: null,
    });
    mockCreateSignedUrl.mockResolvedValue(
      "https://example.supabase.co/signed/struk.jpg"
    );
  });

  it("rejects invalid UUID and non-owned receipts with 404", async () => {
    const invalidRes = await receiptGet(new Request("http://localhost"), {
      params: Promise.resolve({ id: "not-a-uuid" }),
    });
    expect(invalidRes.status).toBe(404);

    mockGetDetail.mockResolvedValue(null);
    const missingRes = await receiptGet(new Request("http://localhost"), {
      params: Promise.resolve({ id: VALID_RECEIPT_ID }),
    });
    expect(missingRes.status).toBe(404);
  });

  it("returns receipt detail and signed URL on GET", async () => {
    mockGetDetail.mockResolvedValue({
      receipt: makeSampleReceipt(),
      items: makeSampleItems(),
    });

    const res = await receiptGet(new Request("http://localhost"), {
      params: Promise.resolve({ id: VALID_RECEIPT_ID }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      receipt: ReceiptRow;
      signedUrl: string;
    };
    expect(body.receipt.id).toBe(VALID_RECEIPT_ID);
    expect(body.signedUrl).toBe("https://example.supabase.co/signed/struk.jpg");
  });

  it("normalizes Indonesian amounts/dates on PATCH and rejects negative total", async () => {
    mockUpdateReceipt.mockResolvedValue({
      receipt: makeSampleReceipt({ total: 12500 }),
      items: makeSampleItems(),
    });

    const validReq = new Request("http://localhost", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        merchant: "Alfamart",
        purchase_date: "28/11/2026",
        category: "Belanja Harian",
        items: [
          {
            name: "Roti",
            qty: 1,
            unit_price: "12.500",
            subtotal: "12.500",
          },
        ],
        subtotal: "12.500",
        tax: "0",
        service_charge: "0",
        discount: "0",
        total: "12.500",
      }),
    });

    const res = await receiptPatch(validReq, {
      params: Promise.resolve({ id: VALID_RECEIPT_ID }),
    });
    expect(res.status).toBe(200);
    expect(mockUpdateReceipt).toHaveBeenCalledWith(
      expect.anything(),
      USER_ID,
      VALID_RECEIPT_ID,
      expect.objectContaining({
        merchant: "Alfamart",
        purchase_date: "2026-11-28",
        total: 12500,
      })
    );

    const negativeReq = new Request("http://localhost", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        merchant: "Alfamart",
        purchase_date: "2026-11-28",
        category: "Belanja Harian",
        items: [],
        subtotal: null,
        tax: 0,
        service_charge: 0,
        discount: 0,
        total: -5000,
      }),
    });

    const badRes = await receiptPatch(negativeReq, {
      params: Promise.resolve({ id: VALID_RECEIPT_ID }),
    });
    expect(badRes.status).toBe(400);
  });

  it("confirms receipt via POST /confirm and handles 422 blocking errors", async () => {
    mockConfirmReceipt.mockResolvedValue({
      ok: false,
      status: 422,
      message: "Nama toko wajib diisi sebelum menyimpan.",
      errors: ["Nama toko wajib diisi sebelum menyimpan."],
    });

    const blockedRes = await confirmPost(
      new Request("http://localhost", { method: "POST" }),
      { params: Promise.resolve({ id: VALID_RECEIPT_ID }) }
    );
    expect(blockedRes.status).toBe(422);

    mockConfirmReceipt.mockResolvedValue({
      ok: true,
      detail: {
        receipt: makeSampleReceipt({
          status: "confirmed",
          confirmed_at: "2026-12-02T10:00:00Z",
        }),
        items: makeSampleItems(),
      },
    });

    const okRes = await confirmPost(
      new Request("http://localhost", { method: "POST" }),
      { params: Promise.resolve({ id: VALID_RECEIPT_ID }) }
    );
    expect(okRes.status).toBe(200);
    const body = (await okRes.json()) as { receipt: ReceiptRow };
    expect(body.receipt.status).toBe("confirmed");
  });

  it("deletes draft and image via DELETE and returns 404 when missing", async () => {
    mockDeleteReceipt.mockResolvedValue(true);
    const okRes = await receiptDelete(new Request("http://localhost"), {
      params: Promise.resolve({ id: VALID_RECEIPT_ID }),
    });
    expect(okRes.status).toBe(200);

    mockDeleteReceipt.mockResolvedValue(false);
    const notFoundRes = await receiptDelete(new Request("http://localhost"), {
      params: Promise.resolve({ id: VALID_RECEIPT_ID }),
    });
    expect(notFoundRes.status).toBe(404);
  });

  it("blocks confirmation on missing required fields or future dates but allows TOTAL_MISMATCH warning", () => {
    expect(
      getConfirmBlockingErrors(
        {
          merchant: "Toko",
          purchase_date: "2026-11-28",
          total: 20000,
          category: "Lainnya",
        },
        [{ code: "TOTAL_MISMATCH", message: "Selisih Rp 500" }]
      )
    ).toEqual([]);

    const blocked = getConfirmBlockingErrors(
      {
        merchant: null,
        purchase_date: "2099-01-01",
        total: null,
        category: null,
      },
      [{ code: "DATE_IN_FUTURE", message: "Tanggal masa depan" }]
    );
    expect(blocked.length).toBeGreaterThanOrEqual(4);
  });
});

describe("duplicate receipt detection (merchant + date + total)", () => {
  it("normalizes merchant names before comparing", () => {
    expect(normalizeMerchantForMatch("Indomaret - Sudirman 42!")).toBe(
      "indomaret sudirman 42"
    );
    expect(normalizeMerchantForMatch(null)).toBe("");
  });

  it("matches another confirmed receipt with identical normalized merchant, date, and total", async () => {
    const fakeSupabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              eq: () => ({
                eq: () => ({
                  neq: () => ({
                    order: () => ({
                      limit: () =>
                        Promise.resolve({
                          data: [
                            {
                              id: "22222222-2222-4222-8222-222222222222",
                              merchant: "INDOMARET SUDIRMAN 42",
                              purchase_date: "2026-12-13",
                              total: 67500,
                            },
                          ],
                          error: null,
                        }),
                    }),
                  }),
                }),
              }),
            }),
          }),
        }),
      }),
    };

    const duplicate = await findPotentialDuplicateReceipt(
      fakeSupabase as never,
      USER_ID,
      {
        excludeReceiptId: VALID_RECEIPT_ID,
        merchant: "Indomaret Sudirman 42",
        purchaseDate: "2026-12-13",
        total: 67500,
      }
    );

    expect(duplicate).toEqual({
      id: "22222222-2222-4222-8222-222222222222",
      merchant: "INDOMARET SUDIRMAN 42",
      purchase_date: "2026-12-13",
      total: 67500,
    });
  });

  it("returns null without querying when merchant, date, or total is missing", async () => {
    const fromSpy = vi.fn();
    const duplicate = await findPotentialDuplicateReceipt(
      { from: fromSpy } as never,
      USER_ID,
      {
        excludeReceiptId: VALID_RECEIPT_ID,
        merchant: null,
        purchaseDate: "2026-12-13",
        total: 67500,
      }
    );

    expect(duplicate).toBeNull();
    expect(fromSpy).not.toHaveBeenCalled();
  });
});
