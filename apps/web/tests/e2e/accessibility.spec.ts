import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const publicRoutes = ["/", "/auth/login", "/auth/register", "/auth/forgot-password"] as const;

for (const route of publicRoutes) {
  test(`${route} kritik Axe ihlali üretmez`, async ({ page }) => {
    await page.goto(route);
    await expect(page.locator("main")).toBeVisible();
    const results = await new AxeBuilder({ page })
      .disableRules(["color-contrast"])
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  });
}

test("klavye odağı görünürdür ve form alanları etiketlidir", async ({ page }) => {
  await page.goto("/auth/login");
  await page.keyboard.press("Tab");
  const focused = page.locator(":focus");
  await expect(focused).toBeVisible();
  await expect(page.getByLabel("E-posta")).toBeVisible();
  await expect(page.getByLabel("Şifre")).toBeVisible();
  await page.getByLabel("E-posta").focus();
  await expect(page.getByLabel("E-posta")).toBeFocused();
});

test("zayıf bağlantıda temel sayfa kullanılabilir kalır", async ({ page, context }) => {
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.emulateNetworkConditions", {
    downloadThroughput: (750 * 1024) / 8,
    latency: 250,
    offline: false,
    uploadThroughput: (250 * 1024) / 8,
  });
  await page.goto("/auth/login", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("button", { name: "Giriş yap" })).toBeEnabled();
});
