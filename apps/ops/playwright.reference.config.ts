import { defineConfig, devices } from "@playwright/test";

/**
 * Reference catalogues screens (ADR-063). Self-contained like the Kiorly edition config: its own Vite dev server on a private port, signed-in sessions injected into
 * sessionStorage, every /api call answered by a stateful fake inside the test (no IdP, no API, no database).
 *   npx playwright test -c playwright.reference.config.ts
 */
const PORT = Number(process.env.OPS_REFERENCE_E2E_PORT ?? 5291);
export default defineConfig({
  testDir: "./e2e", testMatch: /reference-catalogues\.spec\.ts/, timeout: 90_000, expect: { timeout: 10_000 }, fullyParallel: false, workers: 1, reporter: [["list"]], outputDir: "./test-results/reference-catalogues",
  use: { channel: "chrome", trace: "retain-on-failure", screenshot: "only-on-failure", locale: "en-US", timezoneId: "Africa/Cairo" },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome" } }],
  webServer: { command: `npx vite --port ${PORT} --strictPort`, url: `http://localhost:${PORT}`, reuseExistingServer: false, timeout: 60_000, env: { VITE_OIDC_AUTHORITY: `http://localhost:${PORT + 1}`, VITE_KIORLY_ADMIN_HOSTS: "admin.kiorly.localhost" } },
});
