import { expect, test } from "@playwright/test";

const percentile = (values: number[], ratio: number) => {
  const ordered = [...values].sort((a, b) => a - b);
  return ordered[Math.min(ordered.length - 1, Math.ceil(ordered.length * ratio) - 1)] ?? 0;
};

test("production temel rotaları performans bütçesini karşılar", async ({ page }) => {
  const routes = ["/", "/auth/login", "/auth/register"] as const;
  const responseTimes: number[] = [];
  for (const route of routes) {
    await page.goto(route);
    for (let sample = 0; sample < 5; sample += 1) {
      const startedAt = performance.now();
      const response = await page.goto(route, { waitUntil: "domcontentloaded" });
      responseTimes.push(performance.now() - startedAt);
      expect(response?.ok()).toBe(true);
      await expect(page.locator("main")).toBeVisible();
    }
  }
  expect(percentile(responseTimes, 0.95)).toBeLessThan(2_000);
});

test("dashboard yönlendirmesi ve kullanılabilir içerik üç saniye içinde hazırdır", async ({
  page,
}) => {
  const startedAt = performance.now();
  await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/auth\/login\?next=%2Fdashboard$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(performance.now() - startedAt).toBeLessThan(3_000);
});
