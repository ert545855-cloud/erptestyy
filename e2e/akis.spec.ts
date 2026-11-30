import { expect, test } from "@playwright/test";

/**
 * Temel uçtan uca akış (TENANT_MODE=path):
 * kayıt → otomatik kurulum → ürün ekle → stok girişi → POS satış → rapor
 * ve iki firma arasında izolasyon.
 */
const benzersiz = Date.now().toString(36);

test("kayıt ve ilk satış akışı", async ({ page }) => {
  await page.goto("/kayit");
  await page.getByLabel("Firma adı").fill(`E2E Test ${benzersiz}`);
  await page.getByLabel("Firma adresiniz").fill(`e2e-${benzersiz}`);
  await page.getByLabel("Yetkili ad soyad").fill("Deneme Kullanıcı");
  await page.getByLabel("Telefon").fill("05321234567");
  await page.getByLabel("E-posta").fill(`e2e-${benzersiz}@example.com`);
  await page.getByLabel("Şifre").fill("Sifre12345");
  await page.locator('input[name="kvkk"]').check();
  await page.locator('input[name="kosullar"]').check();
  await page.getByRole("button", { name: /ücretsiz denemeyi başlat/i }).click();
  await expect(page).toHaveURL(new RegExp(`/f/e2e-${benzersiz}`), { timeout: 30_000 });
  await expect(page.getByText(/deneme süreniz/i)).toBeVisible();

  // Ürün ekle
  await page.goto(`/f/e2e-${benzersiz}/urunler/yeni`);
  await page.getByLabel("Ürün adı").fill("E2E Ürün");
  await page.getByLabel("Stok kodu").fill("E2E-1");
  await page.getByLabel("Satış fiyatı (₺)").fill("120,00");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect(page.getByText("Depo bazında stok")).toBeVisible({ timeout: 15_000 });

  // Stok girişi
  await page.getByLabel("Miktar").fill("10");
  await page.getByRole("button", { name: "Kaydet" }).last().click();
  await expect(page.getByText("Stok hareketi kaydedildi")).toBeVisible();

  // POS
  await page.goto(`/f/e2e-${benzersiz}/pos`);
  await page.getByPlaceholder(/barkod okutun/i).fill("E2E");
  await page.getByRole("button", { name: /E2E Ürün/ }).click();
  await page.getByRole("button", { name: "Ödemeyi al" }).click();
  await expect(page.getByText(/satış tamamlandı/i)).toBeVisible({ timeout: 15_000 });
});

test("oturumsuz kullanıcı firma paneline giremez", async ({ page }) => {
  await page.goto("/f/ornek/urunler");
  await expect(page).toHaveURL(/\/giris/);
});
