import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  isAuthPagePath,
  isProtectedApiPath,
  isProtectedPagePath,
  sanitizeRedirectPath,
} from "@/lib/auth/routes";
import { loginSchema, registerSchema } from "@/lib/auth/schemas";

const mockGetUser = vi.fn();
const mockHasSupabasePublicConfig = vi.fn();

vi.mock("@/lib/supabase/config", () => ({
  hasSupabasePublicConfig: () => mockHasSupabasePublicConfig(),
  getSupabasePublicConfig: () => ({
    url: "https://example.supabase.co",
    anonKey: "test-anon-key",
  }),
  getSupabaseAdminConfig: () => ({
    url: "https://example.supabase.co",
    anonKey: "test-anon-key",
    serviceRoleKey: "test-service-role-key",
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
  })),
}));

import { requireApiUser } from "@/lib/auth/session";

describe("auth schemas", () => {
  it("normalizes email and validates register password length >= 8", () => {
    const valid = registerSchema.safeParse({
      email: "  Rani@Example.COM ",
      password: "password123",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.email).toBe("rani@example.com");
    }

    const shortPassword = registerSchema.safeParse({
      email: "rani@example.com",
      password: "short",
    });
    expect(shortPassword.success).toBe(false);

    const invalidEmail = loginSchema.safeParse({
      email: "bukan-email",
      password: "password123",
    });
    expect(invalidEmail.success).toBe(false);
  });
});

describe("auth route helpers", () => {
  it("classifies protected pages, protected APIs, and auth pages", () => {
    expect(isProtectedPagePath("/dashboard")).toBe(true);
    expect(isProtectedPagePath("/receipts/123/confirm")).toBe(true);
    expect(isProtectedPagePath("/scan")).toBe(true);
    expect(isProtectedPagePath("/settings")).toBe(true);
    expect(isProtectedPagePath("/")).toBe(false);
    expect(isProtectedPagePath("/demo")).toBe(false);

    expect(isProtectedApiPath("/api/receipts")).toBe(true);
    expect(isProtectedApiPath("/api/receipts/scan")).toBe(true);
    expect(isProtectedApiPath("/api/stats/summary")).toBe(true);
    expect(isProtectedApiPath("/api/export/csv")).toBe(true);
    expect(isProtectedApiPath("/api/feedback/export")).toBe(true);
    expect(isProtectedApiPath("/api/usage")).toBe(true);
    expect(isProtectedApiPath("/api/account")).toBe(true);
    expect(isProtectedApiPath("/api/health")).toBe(false);
    expect(isProtectedApiPath("/api/demo/samples")).toBe(false);

    expect(isAuthPagePath("/login")).toBe(true);
    expect(isAuthPagePath("/register")).toBe(true);
    expect(isAuthPagePath("/dashboard")).toBe(false);
  });

  it("blocks open redirect targets in sanitizeRedirectPath", () => {
    expect(sanitizeRedirectPath("/receipts/123")).toBe("/receipts/123");
    expect(sanitizeRedirectPath("//evil.com")).toBe("/dashboard");
    expect(sanitizeRedirectPath("https://evil.com")).toBe("/dashboard");
    expect(sanitizeRedirectPath("/\\evil.com")).toBe("/dashboard");
    expect(sanitizeRedirectPath(null)).toBe("/dashboard");
  });
});

describe("requireApiUser", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHasSupabasePublicConfig.mockReturnValue(true);
  });

  it("returns 401 UNAUTHORIZED when user is not authenticated", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: null },
      error: null,
    });

    const result = await requireApiUser();
    expect(result.user).toBeNull();
    expect(result.errorResponse?.status).toBe(401);

    const payload = (await result.errorResponse?.json()) as {
      error: { code: string };
    };
    expect(payload.error.code).toBe("UNAUTHORIZED");
  });

  it("returns authenticated user when getUser succeeds", async () => {
    const fakeUser = { id: "user-123", email: "rani@example.com" };
    mockGetUser.mockResolvedValue({
      data: { user: fakeUser },
      error: null,
    });

    const result = await requireApiUser();
    expect(result.errorResponse).toBeNull();
    expect(result.user).toEqual(fakeUser);
  });
});
