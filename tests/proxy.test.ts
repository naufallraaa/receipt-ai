import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetClaims = vi.fn();
const mockHasSupabasePublicConfig = vi.fn();

vi.mock("@/lib/supabase/config", () => ({
  hasSupabasePublicConfig: () => mockHasSupabasePublicConfig(),
  getSupabasePublicConfig: () => ({
    url: "https://example.supabase.co",
    anonKey: "test-anon-key",
  }),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getClaims: mockGetClaims,
    },
  })),
}));

import { proxy } from "@/proxy";

describe("proxy route protection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHasSupabasePublicConfig.mockReturnValue(true);
  });

  it("redirects unauthenticated users from private pages to /login with next param", async () => {
    mockGetClaims.mockResolvedValue({ data: { claims: null }, error: null });

    const request = new NextRequest("http://localhost:3000/dashboard");
    const response = await proxy(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/login?next=%2Fdashboard"
    );
  });

  it("returns 401 JSON when unauthenticated request hits private API", async () => {
    mockGetClaims.mockResolvedValue({ data: { claims: null }, error: null });

    const request = new NextRequest("http://localhost:3000/api/receipts");
    const response = await proxy(request);

    expect(response.status).toBe(401);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe("UNAUTHORIZED");
  });

  it("allows unauthenticated request to public /api/health", async () => {
    mockGetClaims.mockResolvedValue({ data: { claims: null }, error: null });

    const request = new NextRequest("http://localhost:3000/api/health");
    const response = await proxy(request);

    expect(response.status).toBe(200);
  });

  it("redirects authenticated user away from /login to /dashboard", async () => {
    mockGetClaims.mockResolvedValue({
      data: { claims: { sub: "user-123" } },
      error: null,
    });

    const request = new NextRequest("http://localhost:3000/login");
    const response = await proxy(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/dashboard"
    );
  });

  it("allows authenticated user to access /dashboard", async () => {
    mockGetClaims.mockResolvedValue({
      data: { claims: { sub: "user-123" } },
      error: null,
    });

    const request = new NextRequest("http://localhost:3000/dashboard");
    const response = await proxy(request);

    expect(response.status).toBe(200);
  });
});
