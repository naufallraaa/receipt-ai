import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/health/route";

describe("GET /api/health", () => {
  it("returns 200 ok status for the web service", async () => {
    const response = await GET();
    const body = (await response.json()) as {
      status: string;
      service: string;
      timestamp: string;
    };

    expect(response.status).toBe(200);
    expect(body.status).toBe("ok");
    expect(body.service).toBe("receipt-ai-web");
    expect(typeof body.timestamp).toBe("string");
  });
});
