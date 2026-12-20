import { defineConfig } from "@playwright/test";
import base from "../playwright.config";

/* The real config's worker, retry and parallelism settings; only what the fixture
   needs differs: no browser, no sign-in setup, and a JSON report to read. */
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /fixture\.spec\.ts/,
  testIgnore: [],
  projects: [{ name: "fixture" }],
  reporter: [["json"]],
  use: {},
});
