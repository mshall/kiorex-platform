import { defineConfig, devices } from "@playwright/test";

/**
 * Kiorly Pay WS6 Payment Control Center: every module in a real browser (Chrome), English and Arabic (RTL), light and dark, desktop and phone, with axe (WCAG 2.1 AA,
 * serious and critical must be zero). Self-contained like playwright.internal.config.ts: a private Vite port, a signed-in session injected into sessionStorage, and /api answered
 * by the test with the WS2 wire shapes (synthetic accounts, no payer data). The API's own role and maker-checker rules are proven by the WS2 integration suite.
 *   npx playwright test -c playwright.paycontrol.config.ts
 */
const PORT = Number(process.env.OPS_PCC_E2E_PORT ?? 5293);
export default defineConfig({
  testDir: "./e2e", testMatch: /pay-control\.spec\.ts/, timeout: 60_000, expect: { timeout: 10_000 }, fullyParallel: false, workers: 1, reporter: [["list"]], outputDir: "./test-results/pay-control",
  use: { channel: "chrome", trace: "retain-on-failure", screenshot: "only-on-failure", locale: "en-US", timezoneId: "Africa/Cairo" },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome" } }],
  webServer: { command: `npx vite --port ${PORT} --strictPort`, url: `http://localhost:${PORT}`, reuseExistingServer: false, timeout: 60_000, env: { VITE_OIDC_AUTHORITY: `http://localhost:${PORT + 1}` } },
});
