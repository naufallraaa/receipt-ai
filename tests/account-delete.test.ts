import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockGetAuthenticatedUser = vi.fn();
const mockHasSupabasePublicConfig = vi.fn();
const mockHasSupabaseAdminConfig = vi.fn();
const mockCreateSupabaseAdminClient = vi.fn();
const mockCreateSupabaseServerClient = vi.fn();
const mockDeleteAccountAndData = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  getAuthenticatedUser: () => mockGetAuthenticatedUser(),
}));

vi.mock("@/lib/supabase/config", () => ({
  hasSupabasePublicConfig: () => mockHasSupabasePublicConfig(),
  hasSupabaseAdminConfig: () => mockHasSupabaseAdminConfig(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseAdminClient: () => mockCreateSupabaseAdminClient(),
  createSupabaseServerClient: () => mockCreateSupabaseServerClient(),
}));

vi.mock("@/lib/db/account", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/account")>();
  return {
    ...actual,
    deleteAccountAndData: (...args: unknown[]) =>
      mockDeleteAccountAndData(...args),
  };
});

describe("deleteAccountAndData", () => {
  it("removes receipt images (DB + folder orphans), usage counters, and auth user", async () => {
    const removeMock = vi.fn().mockResolvedValue({ error: null });
    const listMock = vi.fn().mockResolvedValue({
      data: [{ name: "img-1.jpg" }, { name: "orphan.jpg" }],
      error: null,
    });
    const usageDeleteEqMock = vi.fn().mockResolvedValue({ error: null });
    const deleteUserMock = vi.fn().mockResolvedValue({ error: null });

    const fakeAdmin = {
      from: (table: string) => {
        if (table === "receipts") {
          return {
            select: () => ({
              eq: () =>
                Promise.resolve({
                  data: [{ image_path: "user-123/img-1.jpg" }],
                  error: null,
                }),
            }),
          };
        }
        if (table === "usage_counters") {
          return {
            delete: () => ({
              eq: usageDeleteEqMock,
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
      storage: {
        from: () => ({
          list: listMock,
          remove: removeMock,
        }),
      },
      auth: {
        admin: {
          deleteUser: deleteUserMock,
        },
      },
    };

    const { deleteAccountAndData } =
      await vi.importActual<typeof import("@/lib/db/account")>(
        "@/lib/db/account"
      );

    const result = await deleteAccountAndData(fakeAdmin as never, "user-123");

    expect(result.removedImages).toBe(2);
    expect(removeMock).toHaveBeenCalledWith([
      "user-123/img-1.jpg",
      "user-123/orphan.jpg",
    ]);
    expect(usageDeleteEqMock).toHaveBeenCalledWith(
      "scope_key",
      "user:user-123"
    );
    expect(deleteUserMock).toHaveBeenCalledWith("user-123");
  });
});

describe("DELETE /api/account", () => {
  const originalDemoEmail = process.env.DEMO_ACCOUNT_EMAIL;
  const originalDemoPassword = process.env.DEMO_ACCOUNT_PASSWORD;

  beforeEach(() => {
    vi.clearAllMocks();
    mockHasSupabasePublicConfig.mockReturnValue(true);
    mockHasSupabaseAdminConfig.mockReturnValue(true);
    mockCreateSupabaseAdminClient.mockReturnValue({});
    mockCreateSupabaseServerClient.mockResolvedValue({
      auth: { signOut: vi.fn().mockResolvedValue({ error: null }) },
    });
    delete process.env.DEMO_ACCOUNT_EMAIL;
    delete process.env.DEMO_ACCOUNT_PASSWORD;
  });

  afterEach(() => {
    if (originalDemoEmail !== undefined) {
      process.env.DEMO_ACCOUNT_EMAIL = originalDemoEmail;
    } else {
      delete process.env.DEMO_ACCOUNT_EMAIL;
    }
    if (originalDemoPassword !== undefined) {
      process.env.DEMO_ACCOUNT_PASSWORD = originalDemoPassword;
    } else {
      delete process.env.DEMO_ACCOUNT_PASSWORD;
    }
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetAuthenticatedUser.mockResolvedValue(null);
    const { DELETE } = await import("@/app/api/account/route");
    const response = await DELETE(
      new NextRequest("http://localhost:3000/api/account", {
        method: "DELETE",
        body: JSON.stringify({ confirmation: "HAPUS" }),
      })
    );
    expect(response.status).toBe(401);
  });

  it("returns 403 when attempting to delete the shared demo account", async () => {
    process.env.DEMO_ACCOUNT_EMAIL = "demo@receiptai.local";
    process.env.DEMO_ACCOUNT_PASSWORD = "demo-password-123";
    mockGetAuthenticatedUser.mockResolvedValue({
      id: "demo-user",
      email: "demo@receiptai.local",
    });

    const { DELETE } = await import("@/app/api/account/route");
    const response = await DELETE(
      new NextRequest("http://localhost:3000/api/account", {
        method: "DELETE",
        body: JSON.stringify({ confirmation: "HAPUS" }),
      })
    );

    expect(response.status).toBe(403);
    expect(mockDeleteAccountAndData).not.toHaveBeenCalled();
  });

  it("returns 400 when confirmation string is missing or wrong", async () => {
    mockGetAuthenticatedUser.mockResolvedValue({
      id: "user-1",
      email: "user@example.com",
    });

    const { DELETE } = await import("@/app/api/account/route");
    const response = await DELETE(
      new NextRequest("http://localhost:3000/api/account", {
        method: "DELETE",
        body: JSON.stringify({ confirmation: "hapus" }),
      })
    );

    expect(response.status).toBe(400);
    expect(mockDeleteAccountAndData).not.toHaveBeenCalled();
  });

  it("deletes account, signs out, and returns 200 on valid confirmation", async () => {
    const signOutMock = vi.fn().mockResolvedValue({ error: null });
    mockCreateSupabaseServerClient.mockResolvedValue({
      auth: { signOut: signOutMock },
    });
    mockGetAuthenticatedUser.mockResolvedValue({
      id: "user-1",
      email: "user@example.com",
    });
    mockDeleteAccountAndData.mockResolvedValue({ removedImages: 3 });

    const { DELETE } = await import("@/app/api/account/route");
    const response = await DELETE(
      new NextRequest("http://localhost:3000/api/account", {
        method: "DELETE",
        body: JSON.stringify({ confirmation: "HAPUS" }),
      })
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ deleted: true, removedImages: 3 });
    expect(mockDeleteAccountAndData).toHaveBeenCalledWith(
      expect.anything(),
      "user-1"
    );
    expect(signOutMock).toHaveBeenCalled();
  });
});
