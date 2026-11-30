import { defineConfig, devices } from "@playwright/test";

/**
 * Uçtan uca testler. Önce:  npm run build && npm run db:seed
 * Çalıştırma:               npx playwright install chromium && npm run test:e2e
 * Not: Yerel ortamda TENANT_MODE=path önerilir (alt alan adı gerektirmez).
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: process.env.E2E_URL ?? "http://localhost:3000",
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
    trace: "retain-on-failure",
    // Sistemde kurulu Chrome'u kullanmak için: PW_CHANNEL=chrome
    ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
  },
  projects: [
    { name: "masaustu", use: { ...devices["Desktop Chrome"] } },
    { name: "telefon", use: { ...devices["Pixel 7"] } },
  ],
  webServer: process.env.E2E_URL
    ? undefined
    : { command: "npm run start", url: "http://localhost:3000/api/saglik", reuseExistingServer: true, timeout: 120_000 },
});
