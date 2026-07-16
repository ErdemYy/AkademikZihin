import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  expect: { timeout: 30_000 },
  fullyParallel: false,
  outputDir: "../../tmp/playwright-portfolio",
  reporter: "list",
  testDir: "./tests/portfolio",
  timeout: 180_000,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node scripts/run-with-local-supabase.mjs dev",
    reuseExistingServer: false,
    timeout: 120_000,
    url: "http://localhost:3000",
  },
  workers: 1,
});
