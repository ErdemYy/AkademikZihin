import type { Database } from "@akademikzihin/shared-types";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { loadLocalSupabaseTestEnvironment } from "../helpers/local-supabase";

const marker = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
const email = `faz3-e2e-${marker}@example.invalid`;
const password = `E2e-${crypto.randomUUID()}-7b`;

test.afterAll(async () => {
  const env = loadLocalSupabaseTestEnvironment();
  const admin = createClient<Database>(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!);
  const users = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  const user = users.data.users.find((candidate) => candidate.email === email);
  if (user) await admin.auth.admin.deleteUser(user.id);
});

test("kayıttan çıkışa temel akademik akış", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await page.goto("/auth/register");
  await page.getByLabel("Ad soyad").fill("E2E Öğrencisi");
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Şifre", { exact: true }).fill(password);
  await page.getByLabel("Şifre tekrar").fill(password);
  await page.getByLabel(/Kullanım şartlarını/).check();
  await page.getByRole("button", { name: "Hesap oluştur" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/courses");
  await page.getByLabel(/Ders adı/).fill("E2E Algoritmalar");
  await page.getByLabel("Ders kodu").fill("E2E101");
  await page.getByRole("button", { name: "Ders ekle" }).click();
  await expect(page.getByRole("heading", { name: "E2E Algoritmalar" })).toBeVisible();
  const courseHref = await page
    .getByRole("link", { name: "E2E Algoritmalar" })
    .getAttribute("href");
  expect(courseHref).toMatch(/^\/courses\/[0-9a-f-]+$/);
  await page.goto(courseHref!);
  await expect(page).toHaveURL(/\/courses\/[0-9a-f-]+$/);
  await expect(page.getByRole("heading", { level: 1, name: "E2E Algoritmalar" })).toBeVisible();

  await page.goto("/schedule");
  const scheduleCourseId = await page.getByRole("option", { name: /E2E101/ }).getAttribute("value");
  await page.getByLabel(/Ders/).selectOption(scheduleCourseId!);
  await page.getByLabel("Gün").selectOption("1");
  await page.locator('input[name="start_time"]').fill("10:00");
  await page.locator('input[name="end_time"]').fill("11:00");
  await page.getByLabel("Başlangıç tarihi").fill("2026-07-01");
  await page.getByRole("button", { name: "Programa ekle" }).click();
  await expect(page.getByText("10:00–11:00")).toBeVisible();
  const scheduleForm = page.locator("section.panel form").first();
  await scheduleForm.locator('select[name="course_id"]').selectOption(scheduleCourseId!);
  await scheduleForm.locator('input[name="start_time"]').fill("10:30");
  await scheduleForm.locator('input[name="end_time"]').fill("11:30");
  await scheduleForm.getByRole("button", { name: "Programa ekle" }).click();
  await expect(scheduleForm.getByRole("status")).toContainText("başka bir dersiniz var");

  await page.goto("/assignments");
  await page.getByLabel("Başlık").fill("E2E Raporu");
  const assignmentCourseId = await page
    .getByRole("option", { name: /E2E101/ })
    .getAttribute("value");
  await page.locator('select[name="course_id"]').first().selectOption(assignmentCourseId!);
  await page.locator('input[name="due_at"]').fill("2026-12-01T18:00");
  await page.getByRole("button", { name: "Ödev ekle" }).click();
  await expect(page.getByRole("heading", { name: "E2E Raporu" })).toBeVisible();

  await page.goto("/exams");
  await page.getByLabel("Başlık").fill("E2E Finali");
  const examCourseId = await page.getByRole("option", { name: /E2E101/ }).getAttribute("value");
  await page.locator('select[name="course_id"]').first().selectOption(examCourseId!);
  await page.getByLabel("Tarih ve saat").fill("2026-12-15T09:00");
  await page.getByRole("button", { name: "Sınav ekle" }).click();
  await expect(page.getByRole("heading", { name: "E2E Finali" })).toBeVisible({
    timeout: 30_000,
  });

  await page.goto("/study-plan/preferences");
  await expect(page.getByRole("heading", { name: "Çalışma tercihleri" })).toBeVisible();
  await page.getByLabel("Günlük maksimum dakika").fill("120");
  await page.getByRole("button", { name: "Tercihleri kaydet" }).click();
  await expect(page.getByRole("status")).toContainText("Çalışma tercihleri kaydedildi");

  await page.goto("/study-plan");
  const periodStart = new Date().toISOString().slice(0, 10);
  const periodEndDate = new Date();
  periodEndDate.setDate(periodEndDate.getDate() + 6);
  await page.getByLabel("Başlangıç").fill(periodStart);
  await page.getByLabel("Bitiş").fill(periodEndDate.toISOString().slice(0, 10));
  await page.getByRole("button", { name: "Plan oluştur" }).click();
  await expect(page.getByText(/Durum: awaiting_approval/)).toBeVisible();
  await expect(page.getByText(/Çakışma:/).first()).toContainText("Yok");
  const planningAxe = await new AxeBuilder({ page }).analyze();
  expect(planningAxe.violations).toEqual([]);
  await page.getByRole("button", { name: "Planı onayla" }).click();
  await expect(page.getByText(/Durum: active/)).toBeVisible();

  await page.goto("/dashboard");
  await expect(page.getByText("E2E Raporu")).toBeVisible();
  await expect(page.getByText("E2E Finali")).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  expect(consoleErrors).toEqual([]);
  await page.getByRole("button", { name: "Çıkış yap" }).click();
  await expect(page).toHaveURL(/\/auth\/login\?notice=signed-out$/);
  await page.goto("/auth/forgot-password");
  await page.getByLabel("E-posta").fill(email);
  await page.getByRole("button", { name: "Yenileme bağlantısı gönder" }).click();
  await expect(page.getByRole("status")).toContainText("şifre yenileme bağlantısı gönderildi");
});
