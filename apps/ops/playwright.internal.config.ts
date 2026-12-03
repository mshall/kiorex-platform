import { defineConfig, devices } from "@playwright/test";

/**
 * Internal back-office dashboards (3 Dec 2026): one test per internal role on its own brand host. Self-contained like playwright.kiorly.config.ts:
 * a private Vite port, a signed-in session injected into sessionStorage, /api answered by the test with the dashboard wire shape (aggregates only).
 * The API side of the same matrix (permissions, audit, step-up, no patient data) is proven against the real API by apps/api/test/internal-roles.int.spec.ts.
 *   npx playwright test -c playwright.internal.config.ts
 */
const PORT = Number(process.env.OPS_INTERNAL_E2E_PORT ?? 5291);
export default defineConfig({
  testDir: "./e2e", testMatch: /internal-dashboards\.spec\.ts/, timeout: 60_000, expect: { timeout: 10_000 }, fullyParallel: false, workers: 1, reporter: [["list"]], outputDir: "./test-results/internal-dashboards",
  use: { channel: "chrome", trace: "retain-on-failure", screenshot: "only-on-failure", locale: "en-US", timezoneId: "Africa/Cairo" },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome" } }],
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`, url: `http://localhost:${PORT}`, reuseExistingServer: false, timeout: 60_000,
    env: { VITE_OIDC_AUTHORITY: `http://localhost:${PORT + 1}`, VITE_KIORLY_ADMIN_HOSTS: "admin.kiorly.localhost" },
  },
});
