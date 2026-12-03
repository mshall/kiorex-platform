import { defineConfig, devices } from "@playwright/test";

/**
 * Kiorly Pay threat 5, checkout script integrity: the PRODUCTION build (npm run build, which writes and checks the Content-Security-Policy) served by vite preview
 * on a private port. The API is answered by the test (fixtures); no stack needed.
 *   VITE_OIDC_AUTHORITY=http://localhost:4978 npm run build && npx playwright test -c playwright.csp.config.ts
 */
export default defineConfig({
  testDir: "./e2e/csp", timeout: 120_000, fullyParallel: false, workers: 1, reporter: [["list"]],
  use: { baseURL: "http://localhost:5981", locale: "en-GB", timezoneId: "Africa/Cairo", ...devices["Desktop Chrome"] },
  webServer: { command: "npx vite preview --port 5981 --strictPort", url: "http://localhost:5981", reuseExistingServer: false, timeout: 60_000 },
});
