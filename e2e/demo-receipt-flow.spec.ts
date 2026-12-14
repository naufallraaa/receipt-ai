import { expect, test } from "@playwright/test";

test.describe("Interactive /demo receipt correction flow", () => {
  test("detects blurry receipt warnings, resolves them live, and saves simulation", async ({
    page,
  }, testInfo) => {
    await page.goto("/demo");

    await expect(
      page.getByRole("heading", { name: "Coba Struk Contoh" })
    ).toBeVisible();
    await expect(page.getByText("0 kuota terpakai")).toBeVisible();

    // Select the 3rd sample ("Struk Pudar (Perlu Koreksi)")
    await page
      .getByRole("button", { name: /Struk Pudar \(Perlu Koreksi\)/i })
      .click();

    // Expect live validation warning banner for missing date + Rp 4.000 total mismatch
    await expect(
      page.getByText("Perlu diperiksa (2 peringatan validasi)")
    ).toBeVisible();
    await expect(page.getByLabel(/Tanggal Belanja/i)).toHaveValue("");

    // Verify mobile photo toggle works cleanly on 360px viewport
    if (testInfo.project.name === "mobile-360") {
      const toggleBtn = page.getByRole("button", { name: "Lihat foto struk" });
      await expect(toggleBtn).toBeVisible();
      await toggleBtn.click();
      await expect(
        page.getByRole("button", { name: "Sembunyikan foto" })
      ).toBeVisible();
      await page.getByRole("button", { name: "Sembunyikan foto" }).click();
    }

    // Fix the missing date
    await page.getByLabel(/Tanggal Belanja/i).fill("2026-12-03");

    // Add the missing faded item (Krupuk Putih Rp 4.000) so sum matches Rp 92.000
    await page.getByRole("button", { name: "+ Tambah Item" }).click();
    await page.getByLabel("Nama item 4").fill("Krupuk Putih");
    const unitInputs = page.getByLabel("Harga Satuan");
    await unitInputs.last().fill("4000");

    // Validation banner should turn green ("Validasi lulus")
    await expect(page.getByText(/Validasi lulus/i)).toBeVisible();

    // Save simulation locally
    await page.getByRole("button", { name: "Simpan Simulasi" }).click();
    await expect(
      page.getByText(/Tersimpan di simulasi sesi browser ini/i)
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "Hasil Simulasi Tersimpan (Sesi Browser Ini)",
      })
    ).toBeVisible();

    // Verify zero horizontal overflow across the whole interactive flow
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
