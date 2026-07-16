import type { Database } from "@akademikzihin/shared-types";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { loadLocalSupabaseTestEnvironment } from "../helpers/local-supabase";

const marker = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
const email = `analytics-e2e-${marker}@example.invalid`;
const password = `Analytics-${crypto.randomUUID()}-9z`;
let userId: string | undefined;

test.beforeAll(async () => {
  const env = loadLocalSupabaseTestEnvironment();
  const admin = createClient<Database>(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!);
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error || !created.data.user) throw created.error ?? new Error("E2E_USER_FAILED");
  userId = created.data.user.id;
  const courseId = crypto.randomUUID();
  const { error: courseError } = await admin.from("courses").insert({
    code: "ANL101",
    id: courseId,
    name: "Analitik Dersi",
    user_id: userId,
  });
  if (courseError) throw courseError;
  const now = new Date();
  const started = new Date(now.getTime() - 60 * 60 * 1000);
  const { error: sessionError } = await admin.from("study_sessions").insert({
    completed_cycles: 2,
    course_id: courseId,
    ended_at: now.toISOString(),
    focus_minutes: 30,
    focus_rating: 4,
    idempotency_key: `analytics-e2e-${marker}`,
    interruption_count: 1,
    last_transition_at: now.toISOString(),
    planned_cycles: 2,
    started_at: started.toISOString(),
    status: "completed",
    total_focus_seconds: 3600,
    user_id: userId,
  });
  if (sessionError) throw sessionError;
  const monday = new Date(now);
  const day = monday.getUTCDay();
  monday.setUTCDate(monday.getUTCDate() - ((day - 1 + 7) % 7));
  const sunday = new Date(monday);
  sunday.setUTCDate(sunday.getUTCDate() + 6);
  const { error: goalError } = await admin.from("academic_goals").insert({
    goal_type: "weekly_study_minutes",
    period_end: sunday.toISOString().slice(0, 10),
    period_start: monday.toISOString().slice(0, 10),
    target_value: 60,
    user_id: userId,
  });
  if (goalError) throw goalError;
});

test.afterAll(async () => {
  if (!userId) return;
  const env = loadLocalSupabaseTestEnvironment();
  const admin = createClient<Database>(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!);
  await admin.auth.admin.deleteUser(userId);
});

test("analitik grafik, tablo, hedef ve haftalık rapor erişilebilir çalışır", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await page.goto("/auth/login");
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Şifre").fill(password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/analytics");
  await expect(page.getByRole("heading", { name: "Analitik" })).toBeVisible();
  await expect(page.getByText("Gerçekleşen çalışma")).toBeVisible();
  await expect(page.getByText("Analitik Dersi")).toBeVisible();
  await expect(page.getByText("Erişilebilir ders çalışma süresi tablosu")).toBeVisible();
  const analyticsAxe = await new AxeBuilder({ page }).analyze();
  expect(analyticsAxe.violations).toEqual([]);

  await page.goto("/goals");
  await expect(page.getByRole("heading", { name: "Akademik hedefler" })).toBeVisible();
  await expect(page.getByText("Haftalık çalışma dakikası").last()).toBeVisible();

  await page.goto("/reports/weekly");
  await page.getByRole("button", { name: "Bu haftanın raporunu oluştur" }).click();
  await expect(page.getByRole("heading", { name: "Haftalık akademik rapor" })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page).toHaveURL(/\/reports\/weekly\/[0-9a-f-]+$/, { timeout: 20_000 });
  await expect(page.getByText("Haftanın yorumu")).toBeVisible();
  await expect(page.getByText("Hedef ilerlemesi")).toBeVisible();
  const reportAxe = await new AxeBuilder({ page }).analyze();
  expect(reportAxe.violations).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
