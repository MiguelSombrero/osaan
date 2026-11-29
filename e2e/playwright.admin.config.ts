import { defineConfig, devices } from "@playwright/test";

// The admin UI's tests, run by the osaan-admin-ui-e2e workflow. An admin tool,
// so one browser is enough.
export default defineConfig({
  testDir: "./tests/admin",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // The tests share the dev database, and one run removes every test skill.
  workers: 1,
  // From the Mac each new connection to a *.local host waits 5 s
  // (docs/common-failures.md); in Testkube a test takes a few seconds.
  timeout: 60_000,
  reporter: "html",
  use: {
    baseURL: process.env.ADMIN_BASE_URL || "https://osaan.admin.local",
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
