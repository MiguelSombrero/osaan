import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/admin",
  // The headers it checks are the deployed nginx's; `make e2e-preview` meets Vite instead.
  testIgnore: process.env.E2E_PREVIEW === "true" ? ["admin-delivery.spec.ts"] : [],
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // The tests share the dev database, and one run removes every test skill.
  workers: 1,
  timeout: 60_000,
  reporter: "html",
  use: {
    baseURL: process.env.ADMIN_BASE_URL || "https://admin.dev.test",
    ignoreHTTPSErrors: true,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
