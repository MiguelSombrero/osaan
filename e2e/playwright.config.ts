import { defineConfig, devices } from "@playwright/test";
import * as dotenv from "dotenv";
import * as path from "path";

const envFile =
  process.env.NODE_ENV === "development" ? ".env.dev" : ".env.local";
const envPath = path.resolve(__dirname, envFile);

dotenv.config({ path: envPath });

/* `make cluster-verify` sets it; the runs on dev after a merge do not. */
const chromiumOnly = process.env.E2E_CHROMIUM_ONLY === "true";

export default defineConfig({
  testDir: "./tests",
  /* playwright.smoke.config.ts and playwright.admin.config.ts run these. */
  testIgnore: ["smoke/**", "smoke-staging/**", "admin/**"],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL:
      process.env.BASE_URL || "https://osaan.dev.test",
    ignoreHTTPSErrors: true,
    trace: "on-first-retry",
  },

  projects: [
    /* Signs in the users the tests share, once: Better Auth allows 3 sign-in
       requests per 10 seconds from one address (tests/support/sign-in.ts). */
    {
      name: "setup",
      testMatch: /.*\.setup\.ts/,
    },

    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["setup"],
    },

    ...(chromiumOnly
      ? []
      : [
          {
            name: "firefox",
            use: { ...devices["Desktop Firefox"] },
            dependencies: ["setup"],
          },
          {
            name: "webkit",
            use: { ...devices["Desktop Safari"] },
            dependencies: ["setup"],
          },
        ]),
  ],
});
