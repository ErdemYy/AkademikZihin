import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/performance",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: process.env.PERFORMANCE_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
  },
  projects: [{ name: "production-chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.PERFORMANCE_EXTERNAL_SERVER
    ? undefined
    : {
        command: "node scripts/run-with-local-supabase.mjs start",
        reuseExistingServer: false,
        timeout: 120_000,
        url: process.env.PERFORMANCE_BASE_URL ?? "http://localhost:3000",
      },
});
