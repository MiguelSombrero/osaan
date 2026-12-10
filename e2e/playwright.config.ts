import { defineConfig, devices } from "@playwright/test";
import * as dotenv from "dotenv";
import * as path from "path";

const envFile =
  process.env.NODE_ENV === "development" ? ".env.dev" : ".env.local";
const envPath = path.resolve(__dirname, envFile);

dotenv.config({ path: envPath });

export default defineConfig({
  testDir: "./tests",
  /* playwright.smoke.config.ts and playwright.admin.config.ts run these. */
  testIgnore: ["smoke/**", "admin/**"],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  /* From the Mac each new connection to a *.local host waits 5 s
     (docs/common-failures.md); in Testkube a test takes a few seconds. */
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

    {
      name: "firefox",
      use: {
        ...devices["Desktop Firefox"],
        // From the Mac Firefox waits 35 s on each new *.local host (docs/common-failures.md). Not in
        // the cluster (Testkube sets CI), where the names resolve to the gateway and this would not.
        ...(process.env.CI
          ? {}
          : { launchOptions: { firefoxUserPrefs: { "network.dns.localDomains": "osaan.dev.test,keycloak.dev.test" } } }),
      },
      dependencies: ["setup"],
    },

    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
      dependencies: ["setup"],
    },
  ],
});
