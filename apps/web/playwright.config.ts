import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 150_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile-chromium",
      use: { ...devices["Pixel 7"] },
      testMatch: /(responsive|integrations|calendar|analytics)\.spec\.ts/,
    },
  ],
  webServer: {
    command: "node scripts/run-with-local-supabase.mjs dev",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    url: process.env.E2E_BASE_URL ?? "http://localhost:3000",
  },
});
