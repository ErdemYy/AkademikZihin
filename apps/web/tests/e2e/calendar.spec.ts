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

test.skip(!enabled, "FAZ 6B Calendar E2E yalnız mock Google modu ile çalışır.");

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

const processInboundSync = async (
  request: import("@playwright/test").APIRequestContext,
  connectionId: string,
  forceFull: boolean,
) => {
  const now = Math.floor(Date.now() / 1000);
  const token = await new SignJWT({ workflow: "calendar.inbound" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer("akademikzihin-n8n")
    .setAudience("akademikzihin-calendar-gateway")
    .setSubject(connectionId)
    .setJti(connectionId)
    .setIssuedAt(now)
    .setExpirationTime(now + 60)
    .sign(Buffer.from(gatewaySecret));
  const response = await request.post(
    `/api/internal/calendar/connections/${connectionId}/inbound`,
    {
      data: { forceFull },
      headers: { Authorization: `Bearer ${token}`, "X-Request-Id": connectionId },
    },
  );
  expect(response.ok(), await response.text()).toBe(true);
  expect((await response.json()).mode).toBe(forceFull ? "full" : "incremental");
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
  await expect(page.getByText("Polling", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Çakışmaları yönet/ })).toBeVisible();

  const environment = loadLocalSupabaseTestEnvironment();
  const admin = createClient<Database>(
    environment.SUPABASE_URL!,
    environment.SUPABASE_SERVICE_ROLE_KEY!,
  );
  const users = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  const user = users.data.users.find((candidate) => candidate.email === email)!;
  const { data: connection } = await admin
    .from("calendar_connections")
    .select("id,calendar_id")
    .eq("user_id", user.id)
    .single();
  await page.getByRole("button", { name: "Tam inbound sync iste" }).click();
  await processInboundSync(request, connection!.id, true);
  await page.reload();
  await expect(page.getByText(/Son tam sync/)).toBeVisible();

  const { data: mapping } = await admin
    .from("calendar_events")
    .select("id,entity_id,entity_type,provider_event_id,base_hash")
    .eq("user_id", user.id)
    .eq("entity_type", "assignment")
    .single();
  const setRemoteAssignment = async (title: string, startsAt: string) => {
    const response = await request.post("http://127.0.0.1:4020/__mock/remote-event", {
      data: {
        calendarId: connection!.calendar_id,
        event: {
          end: {
            dateTime: new Date(Date.parse(startsAt) + 15 * 60_000).toISOString(),
            timeZone: "Europe/Istanbul",
          },
          id: mapping!.provider_event_id,
          start: { dateTime: startsAt, timeZone: "Europe/Istanbul" },
          summary: `Teslim: ${title}`,
        },
      },
    });
    expect(response.ok()).toBe(true);
  };

  await setRemoteAssignment("Google'dan Güncellenen Rapor", "2026-12-03T15:00:00.000Z");
  await page.goto("/settings/integrations");
  await page.getByRole("button", { name: "Artımlı inbound sync iste" }).click();
  await processInboundSync(request, connection!.id, false);
  const { data: remotelyUpdatedAssignment } = await admin
    .from("assignments")
    .select("title,due_at")
    .eq("id", mapping!.entity_id)
    .single();
  expect(remotelyUpdatedAssignment?.title).toBe("Google'dan Güncellenen Rapor");
  expect(new Date(remotelyUpdatedAssignment!.due_at!).toISOString()).toBe(
    "2026-12-03T15:00:00.000Z",
  );
  await page.goto("/assignments");
  await expect(page.getByText("Google'dan Güncellenen Rapor")).toBeVisible();

  await admin
    .from("assignments")
    .update({ title: "Yerel Çakışan Rapor" })
    .eq("id", mapping!.entity_id);
  await setRemoteAssignment("Google Çakışan Rapor", "2026-12-04T15:00:00.000Z");
  await processInboundSync(request, connection!.id, false);
  await page.goto("/settings/integrations/google-calendar/conflicts");
  await expect(page.getByRole("heading", { name: "Senkronizasyon çakışmaları" })).toBeVisible();
  await expect(page.getByRole("button", { name: "AkademikZihin sürümünü kullan" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Google sürümünü kullan" })).toBeVisible();
  await expect(page.getByRole("button", { name: "İkisini de koru" })).toBeVisible();
  await page.getByRole("button", { name: "Google sürümünü kullan" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Google sürümünü kullan" }).click();
  await expect(page.getByRole("heading", { name: "Açık çakışma yok" })).toBeVisible();
  const { data: resolvedAssignment } = await admin
    .from("assignments")
    .select("title,due_at")
    .eq("id", mapping!.entity_id)
    .single();
  expect(resolvedAssignment?.title).toBe("Google Çakışan Rapor");
  expect(new Date(resolvedAssignment!.due_at!).toISOString()).toBe("2026-12-04T15:00:00.000Z");

  await page.goto("/settings/integrations");
  await page.getByRole("link", { name: "Uygunluk iznini ekle" }).click();
  await expect(page).toHaveURL(/\/settings\/integrations\?google=connected$/);
  await expect(page.getByText("Verildi", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Uygunluk takvimlerini yenile" }).click();
  const busySource = page.getByRole("checkbox", { name: /AkademikZihin \(owner\)/ }).last();
  await busySource.check();
  await page.getByRole("button", { name: "Uygunluk kaynaklarını kaydet" }).click();
  await expect
    .poll(async () => {
      const { data: selectedSource } = await admin
        .from("calendar_busy_sources")
        .select("selected")
        .eq("user_id", user.id)
        .eq("selected", true)
        .maybeSingle();
      return selectedSource?.selected ?? false;
    })
    .toBe(true);
  await page.reload();
  await page.getByRole("button", { name: "Uygunluk takvimlerini yenile" }).click();
  await expect
    .poll(async () => {
      const { count } = await admin
        .from("calendar_busy_blocks")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id);
      return count ?? 0;
    })
    .toBeGreaterThan(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Müsait olmayan zamanlar" })).toBeVisible();

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  await page.getByRole("button", { name: "Yalnız bağlantıyı kaldır" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Yalnız bağlantıyı kaldır" }).click();
  await expect(page.getByText("Bağlantı kaldırıldı", { exact: true })).toBeVisible();
  expect(consoleErrors).toEqual([]);
});
