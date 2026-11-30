import { defineConfig, devices } from "@playwright/test";

/** eRx relay ops screen in a real browser on a PRIVATE vite server (port 5742, never 3000/5173/5175/5181/5731); the API is answered at the network layer with a stateful fake (no shared server). */
export default defineConfig({
  testDir: "./e2e",
  testMatch: /rx-relay-page\.spec\.ts/,
  timeout: 60_000,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: "http://127.0.0.1:5742", locale: "en", ...devices["Desktop Chrome"] },
  webServer: { command: "npx vite --port 5742 --strictPort --host 127.0.0.1", url: "http://127.0.0.1:5742", reuseExistingServer: false, timeout: 90_000 },
});
