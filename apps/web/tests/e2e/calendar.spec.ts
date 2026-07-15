import type { Database } from "@akademikzihin/shared-types";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { SignJWT } from "jose";

import { loadLocalSupabaseTestEnvironment } from "../helpers/local-supabase";

const enabled = process.env.E2E_GOOGLE_CALENDAR_MODE === "mock";
const marker = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
const email = `faz6a-e2e-${marker}@example.invalid`;
const password = `E2e-${crypto.randomUUID()}-7b`;
const gatewaySecret = process.env.N8N_CALENDAR_GATEWAY_JWT_SECRET ?? "";

test.skip(!enabled, "FAZ 6A Calendar E2E yalnız mock Google modu ile çalışır.");

test.afterAll(async () => {
  if (!enabled) return;
  const environment = loadLocalSupabaseTestEnvironment();
  const admin = createClient<Database>(
    environment.SUPABASE_URL!,
    environment.SUPABASE_SERVICE_ROLE_KEY!,
  );
  const users = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  const user = users.data.users.find((candidate) => candidate.email === email);
  if (user) await admin.auth.admin.deleteUser(user.id);
});

const processPendingJobs = async (request: import("@playwright/test").APIRequestContext) => {
  const environment = loadLocalSupabaseTestEnvironment();
  const admin = createClient<Database>(
    environment.SUPABASE_URL!,
    environment.SUPABASE_SERVICE_ROLE_KEY!,
  );
  const { data: jobs, error } = await admin
    .from("calendar_sync_jobs")
    .select("id")
    .in("status", ["pending", "retry_wait"])
    .lte("available_at", new Date().toISOString());
  expect(error).toBeNull();
  for (const job of jobs ?? []) {
    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({ workflow: "calendar.outbound" })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setIssuer("akademikzihin-n8n")
      .setAudience("akademikzihin-calendar-gateway")
      .setSubject(job.id)
      .setJti(job.id)
      .setIssuedAt(now)
      .setExpirationTime(now + 60)
      .sign(Buffer.from(gatewaySecret));
    const response = await request.post(`/api/internal/calendar/jobs/${job.id}/execute`, {
      headers: { Authorization: `Bearer ${token}`, "X-Request-Id": job.id },
    });
    expect(response.ok(), await response.text()).toBe(true);
    expect((await response.json()).status).toBe("succeeded");
  }
};

test("mock OAuth ile bağlanır ve ders/ödev/sınav outbound sync akışını tamamlar", async ({
  page,
  request,
}) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await page.goto("/auth/register");
  await page.getByLabel("Ad soyad").fill("FAZ 6A E2E Öğrencisi");
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Şifre", { exact: true }).fill(password);
  await page.getByLabel("Şifre tekrar").fill(password);
  await page.getByLabel(/Kullanım şartlarını/).check();
  await page.getByRole("button", { name: "Hesap oluştur" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/settings/integrations");
  await page.getByRole("link", { name: "Google Calendar’ı bağla" }).click();
  await expect(page).toHaveURL(/\/settings\/integrations\?google=connected$/);
  await expect(page.getByRole("heading", { name: "Google Calendar" })).toBeVisible();
  await expect(page.getByText("Bağlı", { exact: true })).toBeVisible();
  await expect(page.getByText("Yalnız uygulama takvimi")).toBeVisible();

  await page.goto("/courses");
  await page.getByLabel(/Ders adı/).fill("FAZ6A Algoritmalar");
  await page.getByLabel("Ders kodu").fill("CAL101");
  await page.getByRole("button", { name: "Ders ekle" }).click();

  await page.goto("/schedule");
  const courseId = await page.getByRole("option", { name: /CAL101/ }).getAttribute("value");
  await page.locator('select[name="course_id"]').first().selectOption(courseId!);
  await page.getByLabel("Gün").selectOption("1");
  await page.locator('input[name="start_time"]').fill("10:00");
  await page.locator('input[name="end_time"]').fill("11:00");
  await page.getByLabel("Başlangıç tarihi").fill("2026-09-01");
  await page.getByRole("button", { name: "Programa ekle" }).click();

  await page.goto("/assignments");
  await page.getByLabel("Başlık").fill("FAZ6A Raporu");
  await page.locator('select[name="course_id"]').first().selectOption(courseId!);
  await page.locator('input[name="due_at"]').fill("2026-12-01T18:00");
  await page.getByRole("button", { name: "Ödev ekle" }).click();

  await page.goto("/exams");
  await page.getByLabel("Başlık").fill("FAZ6A Finali");
  await page.locator('select[name="course_id"]').first().selectOption(courseId!);
  await page.getByLabel("Tarih ve saat").fill("2026-12-15T09:00");
  await page.getByRole("button", { name: "Sınav ekle" }).click();

  await processPendingJobs(request);
  for (const path of ["/schedule", "/assignments", "/exams"]) {
    await page.goto(path);
    await expect(page.getByText("Takvime eklendi", { exact: true }).first()).toBeVisible();
  }

  await page.goto("/settings/integrations");
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  await page.getByRole("button", { name: "Yalnız bağlantıyı kaldır" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Yalnız bağlantıyı kaldır" }).click();
  await expect(page.getByText("Bağlantı kaldırıldı", { exact: true })).toBeVisible();
  expect(consoleErrors).toEqual([]);
});
