import { expect, test } from "@playwright/test";

test.describe("Landing, public pages, and auth guards", () => {
  test("renders landing page cleanly without horizontal overflow", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", {
        name: /Catat pengeluaran harian dari foto struk belanja/i,
      })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Coba Struk Contoh" })
    ).toBeVisible();
    await expect(page.getByText("Indomaret Sudirman 42")).toBeVisible();
    await expect(page.getByText("Rp 67.500")).toBeVisible();

    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("shows Google OAuth and validates register password length", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(
      page.getByRole("heading", { name: "Masuk ke ReceiptAI" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Lanjutkan dengan Google" })
    ).toBeVisible();

    await page.goto("/register");
    await expect(
      page.getByRole("heading", { name: "Buat Akun Baru" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Daftar dengan Google" })
    ).toBeVisible();

    await page.getByLabel("Email").fill("penguji@example.com");
    await page.getByLabel("Kata Sandi").fill("12345");
    await page.getByRole("button", { name: "Buat Akun" }).click();

    await expect(page.getByText(/minimal 8 karakter/i).first()).toBeVisible();
  });

  test("redirects unauthenticated private routes to /login and blocks private API", async ({
    page,
    request,
  }) => {
    for (const protectedPath of [
      "/dashboard",
      "/receipts",
      "/scan",
      "/settings",
    ]) {
      await page.goto(protectedPath);
      await expect(page).toHaveURL(
        new RegExp(`/login\\?next=${encodeURIComponent(protectedPath)}`)
      );
    }

    const apiResponse = await request.get("/api/receipts");
    expect(apiResponse.status()).toBe(401);
  });

  test("serves privacy policy and offline pages cleanly", async ({ page }) => {
    await page.goto("/privacy");
    await expect(
      page.getByRole("heading", { name: "Kebijakan Privasi Singkat" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Pemrosesan AI & Tier Gratis/i })
    ).toBeVisible();

    await page.goto("/offline");
    await expect(
      page.getByRole("heading", { name: "Tidak ada koneksi internet" })
    ).toBeVisible();
  });
});
