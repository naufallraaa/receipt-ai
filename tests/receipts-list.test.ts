import type { SupabaseClient } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  escapeIlikePattern,
  ReceiptListQuerySchema,
} from "@/lib/receipts/schemas";

const mockRequireApiUser = vi.fn();
const mockListReceiptsForUser = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  requireApiUser: () => mockRequireApiUser(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({})),
}));

vi.mock("@/lib/db/receipts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/receipts")>();
  return {
    ...actual,
    listReceiptsForUser: (...args: unknown[]) =>
      mockListReceiptsForUser(...args),
  };
});

import { GET } from "@/app/api/receipts/route";
import { listReceiptsForUser } from "@/lib/db/receipts";

describe("ReceiptListQuerySchema and wildcard escaping", () => {
  it("escapes %, _, and backslash for ILIKE queries", () => {
    expect(escapeIlikePattern("100%_toko\\a")).toBe("100\\%\\_toko\\\\a");
  });

  it("parses defaults and valid filter combinations", () => {
    const defaults = ReceiptListQuerySchema.safeParse({});
    expect(defaults.success).toBe(true);
    if (defaults.success) {
      expect(defaults.data.page).toBe(1);
      expect(defaults.data.limit).toBe(10);
    }

    const filtered = ReceiptListQuerySchema.safeParse({
      from: "2026-11-01",
      to: "2026-11-30",
      category: "Makanan & Minuman",
      q: "  Indomaret  ",
      page: "2",
      limit: "20",
    });
    expect(filtered.success).toBe(true);
    if (filtered.success) {
      expect(filtered.data.q).toBe("Indomaret");
      expect(filtered.data.page).toBe(2);
      expect(filtered.data.limit).toBe(20);
    }
  });

  it("rejects inverted date ranges, invalid category, and out-of-range pagination", () => {
    expect(
      ReceiptListQuerySchema.safeParse({
        from: "2026-12-10",
        to: "2026-12-01",
      }).success
    ).toBe(false);

    expect(
      ReceiptListQuerySchema.safeParse({
        category: "Kripto",
      }).success
    ).toBe(false);

    expect(
      ReceiptListQuerySchema.safeParse({
        page: "0",
      }).success
    ).toBe(false);

    expect(
      ReceiptListQuerySchema.safeParse({
        limit: "100",
      }).success
    ).toBe(false);
  });
});

describe("GET /api/receipts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireApiUser.mockResolvedValue({
      user: { id: "user-123", email: "rani@example.com" },
      errorResponse: null,
    });
  });

  it("returns 401 when unauthenticated", async () => {
    mockRequireApiUser.mockResolvedValue({
      user: null,
      errorResponse: new Response(
        JSON.stringify({ error: { code: "UNAUTHORIZED", message: "No auth" } }),
        { status: 401 }
      ),
    });

    const req = new NextRequest("http://localhost:3000/api/receipts");
    const res = await GET(req);
    expect(res.status).toBe(401);
  });

  it("returns 400 when filter query parameters are invalid", async () => {
    const req = new NextRequest(
      "http://localhost:3000/api/receipts?from=2026-12-10&to=2026-12-01"
    );
    const res = await GET(req);
    expect(res.status).toBe(400);
    expect(mockListReceiptsForUser).not.toHaveBeenCalled();
  });

  it("returns paginated receipts list for the authenticated user", async () => {
    mockListReceiptsForUser.mockResolvedValue({
      items: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          merchant: "Indomaret",
          purchase_date: "2026-11-28",
          total: 23000,
          category: "Belanja Harian",
          status: "confirmed",
          validation_warnings: [],
          created_at: "2026-11-28T10:00:00Z",
        },
      ],
      pagination: {
        page: 1,
        limit: 10,
        totalCount: 1,
        totalPages: 1,
      },
    });

    const req = new NextRequest(
      "http://localhost:3000/api/receipts?q=Indomaret&category=Belanja+Harian"
    );
    const res = await GET(req);
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      items: Array<{ merchant: string }>;
      pagination: { totalCount: number };
    };
    expect(body.items[0]?.merchant).toBe("Indomaret");
    expect(body.pagination.totalCount).toBe(1);
    expect(mockListReceiptsForUser).toHaveBeenCalledWith(
      expect.anything(),
      "user-123",
      expect.objectContaining({
        q: "Indomaret",
        category: "Belanja Harian",
        page: 1,
        limit: 10,
      })
    );
  });
});

describe("listReceiptsForUser query builder", () => {
  it("applies user_id, confirmed status, escaped ilike, and range pagination", async () => {
    const calls: Array<{ method: string; args: unknown[] }> = [];
    const chain = {
      select: (...args: unknown[]) => {
        calls.push({ method: "select", args });
        return chain;
      },
      eq: (...args: unknown[]) => {
        calls.push({ method: "eq", args });
        return chain;
      },
      gte: (...args: unknown[]) => {
        calls.push({ method: "gte", args });
        return chain;
      },
      lte: (...args: unknown[]) => {
        calls.push({ method: "lte", args });
        return chain;
      },
      ilike: (...args: unknown[]) => {
        calls.push({ method: "ilike", args });
        return chain;
      },
      order: (...args: unknown[]) => {
        calls.push({ method: "order", args });
        return chain;
      },
      range: (...args: unknown[]) => {
        calls.push({ method: "range", args });
        return Promise.resolve({ data: [], count: 15, error: null });
      },
    };

    const fakeSupabase = {
      from: () => chain,
    } as unknown as SupabaseClient;

    const actualDb =
      await vi.importActual<typeof import("@/lib/db/receipts")>(
        "@/lib/db/receipts"
      );

    const result = await actualDb.listReceiptsForUser(
      fakeSupabase,
      "user-xyz",
      {
        from: "2026-11-01",
        to: "2026-11-30",
        category: "Makanan & Minuman",
        q: "100%_kopi",
        page: 2,
        limit: 10,
      }
    );

    expect(result.pagination).toEqual({
      page: 2,
      limit: 10,
      totalCount: 15,
      totalPages: 2,
    });
    expect(calls).toContainEqual({
      method: "eq",
      args: ["user_id", "user-xyz"],
    });
    expect(calls).toContainEqual({
      method: "eq",
      args: ["status", "confirmed"],
    });
    expect(calls).toContainEqual({
      method: "ilike",
      args: ["merchant", "%100\\%\\_kopi%"],
    });
    expect(calls).toContainEqual({ method: "range", args: [10, 19] });
    expect(listReceiptsForUser).toBeDefined();
  });
});
