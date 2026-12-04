import { defineConfig, devices } from "@playwright/test";

/** The private patient-feedback stack (e2e/feedback/stack.mjs up): web :5197, API :4792, fake Passport :4791, fake Kiorly :4793. No web server is started from here. */
export default defineConfig({
  testDir: ".",
  testMatch: /feedback\.spec\.ts/,
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: process.env.KX_FEEDBACK_URL ?? "http://localhost:5197", trace: "retain-on-failure", screenshot: "only-on-failure", locale: "en-GB", timezoneId: "Africa/Cairo", actionTimeout: 20_000, navigationTimeout: 40_000, ...devices["Desktop Chrome"] },
});
