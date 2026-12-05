import { defineConfig, devices } from "@playwright/test";

/** The private applicant-portal stack (e2e/apply/stack.mjs up): web :5199, API :4796, fake Passport :4795. No web server is started from here. */
export default defineConfig({
  testDir: ".",
  testMatch: /apply\.spec\.ts/,
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: process.env.KX_APPLY_URL ?? "http://localhost:5199", trace: "retain-on-failure", screenshot: "only-on-failure", locale: "en-GB", timezoneId: "Africa/Cairo", actionTimeout: 20_000, navigationTimeout: 40_000, ...devices["Desktop Chrome"] },
});
