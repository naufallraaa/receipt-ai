import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockRequireApiUser = vi.fn();
const mockGetDailyUsageForUser = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  requireApiUser: () => mockRequireApiUser(),
}));

vi.mock("@/lib/usage/quota", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/usage/quota")>();
  return {
    ...actual,
    getDailyUsageForUser: (userId: string) => mockGetDailyUsageForUser(userId),
  };
});

import { GET } from "@/app/api/usage/route";
import { getScanLimits } from "@/lib/usage/quota";

describe("getScanLimits env parsing", () => {
  const originalUserLimit = process.env.DAILY_SCAN_LIMIT_PER_USER;
  const originalGlobalLimit = process.env.DAILY_SCAN_LIMIT_GLOBAL;

  afterEach(() => {
    if (originalUserLimit === undefined) {
      delete process.env.DAILY_SCAN_LIMIT_PER_USER;
    } else {
      process.env.DAILY_SCAN_LIMIT_PER_USER = originalUserLimit;
    }
    if (originalGlobalLimit === undefined) {
      delete process.env.DAILY_SCAN_LIMIT_GLOBAL;
    } else {
      process.env.DAILY_SCAN_LIMIT_GLOBAL = originalGlobalLimit;
    }
  });

  it("falls back to defaults when env values are missing or invalid", () => {
    delete process.env.DAILY_SCAN_LIMIT_PER_USER;
    delete process.env.DAILY_SCAN_LIMIT_GLOBAL;
    expect(getScanLimits()).toEqual({
      userDailyLimit: 10,
      globalDailyLimit: 200,
    });

    process.env.DAILY_SCAN_LIMIT_PER_USER = "-5";
    process.env.DAILY_SCAN_LIMIT_GLOBAL = "bukan-angka";
    expect(getScanLimits()).toEqual({
      userDailyLimit: 10,
      globalDailyLimit: 200,
    });
  });

  it("uses positive integer env overrides when configured", () => {
    process.env.DAILY_SCAN_LIMIT_PER_USER = "15";
    process.env.DAILY_SCAN_LIMIT_GLOBAL = "350";
    expect(getScanLimits()).toEqual({
      userDailyLimit: 15,
      globalDailyLimit: 350,
    });
  });
});

describe("GET /api/usage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when user is unauthenticated", async () => {
    mockRequireApiUser.mockResolvedValue({
      user: null,
      errorResponse: new Response(
        JSON.stringify({ error: { code: "UNAUTHORIZED", message: "No auth" } }),
        { status: 401 }
      ),
    });

    const response = await GET();
    expect(response.status).toBe(401);
    expect(mockGetDailyUsageForUser).not.toHaveBeenCalled();
  });

  it("returns 200 with daily scan usage summary for authenticated user", async () => {
    mockRequireApiUser.mockResolvedValue({
      user: { id: "user-123", email: "rani@example.com" },
      errorResponse: null,
    });
    mockGetDailyUsageForUser.mockResolvedValue({
      dayWib: "2026-12-04",
      userUsed: 3,
      userLimit: 10,
      userRemaining: 7,
      globalAvailable: true,
    });

    const response = await GET();
    expect(response.status).toBe(200);

    const body = (await response.json()) as {
      dayWib: string;
      userUsed: number;
      userLimit: number;
      userRemaining: number;
      globalAvailable: boolean;
    };
    expect(body).toEqual({
      dayWib: "2026-12-04",
      userUsed: 3,
      userLimit: 10,
      userRemaining: 7,
      globalAvailable: true,
    });
    expect(mockGetDailyUsageForUser).toHaveBeenCalledWith("user-123");
  });
});
