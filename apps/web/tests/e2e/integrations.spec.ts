import type { Database } from "@akademikzihin/shared-types";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { loadLocalSupabaseTestEnvironment } from "../helpers/local-supabase";

const mode = process.env.E2E_N8N_MODE;
const marker = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
const email = `faz4-e2e-${mode ?? "skip"}-${marker}@example.invalid`;
const password = `E2e-${crypto.randomUUID()}-7b`;

test.skip(!mode, "FAZ 4 n8n E2E yalnız automation job içinde çalışır.");

test.afterAll(async () => {
  if (!mode) return;
  const environment = loadLocalSupabaseTestEnvironment();
  const admin = createClient<Database>(
    environment.SUPABASE_URL!,
    environment.SUPABASE_SERVICE_ROLE_KEY!,
  );
  const users = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  const user = users.data.users.find((candidate) => candidate.email === email);
  if (user) await admin.auth.admin.deleteUser(user.id);
});

const register = async (page: import("@playwright/test").Page) => {
  await page.goto("/auth/register");
  await page.getByLabel("Ad soyad").fill("FAZ 4 E2E Öğrencisi");
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Şifre", { exact: true }).fill(password);
  await page.getByLabel("Şifre tekrar").fill(password);
  await page.getByLabel(/Kullanım şartlarını/).check();
  await page.getByRole("button", { name: "Hesap oluştur" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
};

test("[online] authenticated n8n bağlantı testi request ID döndürür", async ({ page }) => {
  test.skip(mode !== "online", "Bu senaryo çalışan n8n gerektirir.");
  await register(page);
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  await page.goto("/settings/integrations");
  await page.getByRole("button", { name: "Bağlantıyı test et" }).click();
  await expect(page.getByRole("status")).toContainText("güvenli bağlantı kuruldu");
  await expect(page.getByText("Bağlı", { exact: true })).toBeVisible();
  await expect(page.locator(".integration-details dd").nth(1)).toHaveText(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("[offline] n8n kapalıyken kullanıcı dostu hata gösterir", async ({ page }) => {
  test.skip(mode !== "offline", "Bu senaryo durdurulmuş n8n gerektirir.");
  await register(page);
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  await page.goto("/settings/integrations");
  await page.getByRole("button", { name: "Bağlantıyı test et" }).click();
  await expect(page.getByRole("status")).toContainText("Otomasyon servisine şu anda ulaşılamıyor.");
  await expect(page.getByText("Bağlantı kurulamadı", { exact: true })).toBeVisible();
  expect(consoleErrors).toEqual([]);
});
