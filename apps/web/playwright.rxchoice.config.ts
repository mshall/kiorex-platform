import { defineConfig, devices } from "@playwright/test";

/** eRx P2-5 patient pharmacy choice in a real browser on a PRIVATE vite server (port 5744, never 5180/5393/5394); the API is answered at the network layer by a stateful fake and the sign-in is a session injected into sessionStorage (no Passport, no shared server). */
export default defineConfig({
  testDir: "./e2e", testMatch: /rx-choice\.spec\.ts/, timeout: 60_000, expect: { timeout: 10_000 }, fullyParallel: false, workers: 1, reporter: [["list"]],
  use: { baseURL: "http://localhost:5744", storageState: "./e2e/consent-seed.json", trace: "retain-on-failure", screenshot: "only-on-failure", timezoneId: "Africa/Cairo", ...devices["Desktop Chrome"] },
  webServer: { command: "npx vite --port 5744 --strictPort", url: "http://localhost:5744", reuseExistingServer: false, timeout: 90_000 },
});
