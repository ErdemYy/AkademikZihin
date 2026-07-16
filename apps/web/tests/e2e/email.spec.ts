import type { Database } from "@akademikzihin/shared-types";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { loadLocalSupabaseTestEnvironment } from "../helpers/local-supabase";

const marker = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
const email = `email-e2e-${marker}@example.invalid`;
const password = `Email-${crypto.randomUUID()}-9z`;
let userId: string | undefined;

test.beforeAll(async () => {
  const env = loadLocalSupabaseTestEnvironment();
  const admin = createClient<Database>(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!);
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error || !created.data.user) throw created.error ?? new Error("E2E_USER_FAILED");
  userId = created.data.user.id;
  const courseId = crypto.randomUUID();
  const connectionId = crypto.randomUUID();
  const messageId = crypto.randomUUID();
  const { error } = await admin.from("courses").insert({
    code: "EML101",
    id: courseId,
    name: "E-posta Güvenliği",
    user_id: userId,
  });
  if (error) throw error;
  const { error: connectionError } = await admin.from("email_connections").insert({
    account_email: "student@example.test",
    granted_scopes: ["mock:academic-email:readonly"],
    id: connectionId,
    provider: "mock",
    status: "active",
    user_id: userId,
  });
  if (connectionError) throw connectionError;
  const { error: messageError } = await admin.from("email_messages").insert({
    connection_id: connectionId,
    content_sha256: "a".repeat(64),
    id: messageId,
    provider_message_id: `e2e-${marker}`,
    received_at: new Date().toISOString(),
    safe_excerpt: "EML101 güvenli e-posta ödevi 2026-12-20 18:00 tarihinde teslim edilecek.",
    sender_address: "teacher@example.test",
    sender_name: "Öğretim Üyesi",
    subject: "EML101 ödev duyurusu",
    user_id: userId,
  });
  if (messageError) throw messageError;
  const { error: extractionError } = await admin.from("email_extractions").insert({
    confidence: 0.95,
    email_message_id: messageId,
    extraction_type: "assignment",
    parsed_payload: {
      courseId,
      description: "E-posta kaynaklı güvenli taslak",
      dueAt: "2026-12-20T15:00:00.000Z",
      estimatedMinutes: 60,
      priority: "medium",
      title: "EML101 güvenli e-posta ödevi",
    },
    source_excerpt: "EML101 güvenli e-posta ödevi 2026-12-20 18:00 tarihinde teslim edilecek.",
    status: "awaiting_confirmation",
    user_id: userId,
  });
  if (extractionError) throw extractionError;
});

test.afterAll(async () => {
  if (!userId) return;
  const env = loadLocalSupabaseTestEnvironment();
  const admin = createClient<Database>(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!);
  await admin.auth.admin.deleteUser(userId);
});

test("güvenli e-posta taslağı kaynak gösterir ve açık onayla assignment oluşturur", async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await page.goto("/auth/login");
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Şifre").fill(password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/email/extractions");
  await page.getByRole("link", { name: /EML101 güvenli e-posta ödevi/ }).click();
  await expect(page.getByRole("heading", { name: "EML101 güvenli e-posta ödevi" })).toBeVisible();
  await expect(page.getByText("Öğretim Üyesi")).toBeVisible();
  await expect(page.getByText(/2026-12-20 18:00/)).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Onayla" }).click();
  await page.goto("/assignments");
  await expect(page.getByRole("heading", { name: "EML101 güvenli e-posta ödevi" })).toBeVisible();
  expect(consoleErrors).toEqual([]);
});
