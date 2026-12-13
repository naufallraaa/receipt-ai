import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

describe("PWA manifest, icons, and service worker", () => {
  it("exports a valid standalone manifest with Warm Monochrome + Money Green theme", () => {
    const config = manifest();

    expect(config.short_name).toBe("ReceiptAI");
    expect(config.display).toBe("standalone");
    expect(config.start_url).toBe("/dashboard");
    expect(config.background_color).toBe("#FAF9F6");
    expect(config.theme_color).toBe("#1B5E3F");
    expect(config.icons?.length).toBeGreaterThanOrEqual(3);
    expect(config.shortcuts?.some((s) => s.url === "/scan")).toBe(true);
  });

  it("ships valid PNG files for all PWA and Apple touch icons", () => {
    const iconPaths = [
      "public/icons/icon-192.png",
      "public/icons/icon-512.png",
      "public/icons/icon-maskable-512.png",
      "app/apple-icon.png",
    ];

    for (const relPath of iconPaths) {
      const fullPath = path.resolve(process.cwd(), relPath);
      expect(existsSync(fullPath), `${relPath} should exist`).toBe(true);
      const header = readFileSync(fullPath).subarray(0, 8);
      expect(header.equals(PNG_SIGNATURE), `${relPath} must be valid PNG`).toBe(
        true
      );
    }
  });

  it("includes a service worker that excludes private API and auth routes from caching", () => {
    const swPath = path.resolve(process.cwd(), "public/sw.js");
    expect(existsSync(swPath)).toBe(true);

    const source = readFileSync(swPath, "utf8");
    expect(source).toContain('"/offline"');
    expect(source).toContain('"/api/"');
    expect(source).toContain('"/auth/"');
  });
});
