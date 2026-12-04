import { defineConfig, devices } from "@playwright/test";

/** The private patient-reliability stack (e2e/reliability/stack.mjs up): web :5194, ops :5195, API :4752, fake Passport :4751. No web server is started from here. */
export default defineConfig({
  testDir: ".",
  testMatch: /reliability\.spec\.ts/,
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: process.env.KX_REL_URL ?? "http://localhost:5194", trace: "retain-on-failure", screenshot: "only-on-failure", locale: "en-GB", timezoneId: "Africa/Cairo", actionTimeout: 20_000, navigationTimeout: 40_000, ...devices["Desktop Chrome"] },
});
