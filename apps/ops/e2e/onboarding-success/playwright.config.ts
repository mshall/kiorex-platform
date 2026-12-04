import { defineConfig, devices } from "@playwright/test";

/** The private OB-19 / OB-36 stack (e2e/onboarding-success/stack.mjs up): ops :5196, API :4762, fake Passport :4761. Not part of the default ops run (own file pattern). */
export default defineConfig({
  testDir: ".",
  testMatch: /onboarding-success\.e2e\.ts/,
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: process.env.KX_OBK_URL ?? "http://localhost:5196", trace: "retain-on-failure", screenshot: "only-on-failure", locale: "en-GB", timezoneId: "Africa/Cairo", actionTimeout: 20_000, navigationTimeout: 40_000, ...devices["Desktop Chrome"] },
});
