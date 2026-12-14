import { expect, test } from "@playwright/test";

test.describe("PWA endpoints and public API contracts", () => {
  test("serves valid standalone web manifest and uncached service worker", async ({
    request,
  }) => {
    const manifestRes = await request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as {
      short_name: string;
      display: string;
      theme_color: string;
      icons: Array<{ src: string; sizes: string }>;
    };
    expect(manifest.short_name).toBe("ReceiptAI");
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toBe("#1B5E3F");
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);

    const swRes = await request.get("/sw.js");
    expect(swRes.status()).toBe(200);
    expect(swRes.headers()["cache-control"]).toContain("no-cache");
  });

  test("serves health check and pre-cached demo samples API with 0 quota", async ({
    request,
  }) => {
    const healthRes = await request.get("/api/health");
    expect(healthRes.status()).toBe(200);

    const samplesRes = await request.get("/api/demo/samples");
    expect(samplesRes.status()).toBe(200);
    const body = (await samplesRes.json()) as {
      cached: boolean;
      quotaUsed: number;
      samples: unknown[];
    };
    expect(body.cached).toBe(true);
    expect(body.quotaUsed).toBe(0);
    expect(body.samples).toHaveLength(3);
  });
});
