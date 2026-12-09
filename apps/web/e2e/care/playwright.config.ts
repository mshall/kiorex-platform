import { defineConfig, devices } from "@playwright/test";

/** The private "My care" stack (e2e/care/stack.mjs up): web :5193, API :4742 (mock vertical products), fake Passport :4741. No web server is started from here. */
export default defineConfig({
  testDir: ".",
  testMatch: /care(-hub)?\.spec\.ts/,
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: process.env.KX_CARE_URL ?? "http://localhost:5193", trace: "retain-on-failure", screenshot: "only-on-failure", locale: "en-GB", timezoneId: "Africa/Cairo", actionTimeout: 20_000, navigationTimeout: 40_000, ...devices["Desktop Chrome"] },
});
