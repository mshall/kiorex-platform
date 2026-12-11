import { defineConfig, devices } from "@playwright/test";

/** Identity Governance Center in a real browser with a mocked API (private Vite port): `npx playwright test -c playwright.identity.config.ts`. */
const PORT = Number(process.env.OPS_IDG_E2E_PORT ?? 5297);
export default defineConfig({
  testDir: "./e2e", testMatch: /identity-governance\.spec\.ts/, timeout: 120_000, expect: { timeout: 20_000 }, fullyParallel: false, workers: 1, reporter: [["list"]], outputDir: "./test-results/identity-governance",
  use: { baseURL: `http://localhost:${PORT}`, channel: "chrome", trace: "retain-on-failure", screenshot: "only-on-failure", locale: "en-US", timezoneId: "Africa/Cairo" },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome" } }],
  webServer: { command: `npx vite --port ${PORT} --strictPort`, url: `http://localhost:${PORT}`, reuseExistingServer: false, timeout: 120_000, env: { VITE_OIDC_AUTHORITY: `http://localhost:4400` } },
});
