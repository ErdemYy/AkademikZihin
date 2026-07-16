import type { Database } from "@akademikzihin/shared-types";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { loadLocalSupabaseTestEnvironment } from "../helpers/local-supabase";

const marker = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
const email = `rag-e2e-${marker}@example.invalid`;
const password = `Rag-${crypto.randomUUID()}-8x`;
const documentId = crypto.randomUUID();
const chunkId = crypto.randomUUID();
let userId: string | undefined;

test.beforeAll(async () => {
  const env = loadLocalSupabaseTestEnvironment();
  const admin = createClient<Database>(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!);
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error || !created.data.user) throw created.error ?? new Error("E2E_USER_FAILED");
  userId = created.data.user.id;
  const { error: documentError } = await admin.from("documents").insert({
    id: documentId,
    user_id: userId,
    title: "RAG Algoritma Kaynağı",
    original_filename: "rag.txt",
    storage_path: `${userId}/${documentId}/rag.txt`,
    mime_type: "text/plain",
    file_extension: "txt",
    byte_size: 80,
    sha256: "a".repeat(64),
    status: "ready",
    page_count: 1,
  });
  if (documentError) throw documentError;
  const { error: chunkError } = await admin.from("document_chunks").insert({
    id: chunkId,
    document_id: documentId,
    user_id: userId,
    page_start: 1,
    page_end: 1,
    chunk_index: 0,
    content: "Dijkstra algoritması negatif olmayan kenar ağırlıklarıyla çalışır.",
    token_estimate: 15,
    content_hash: "b".repeat(64),
  });
  if (chunkError) throw chunkError;
});

test.afterAll(async () => {
  if (!userId) return;
  const env = loadLocalSupabaseTestEnvironment();
  const admin = createClient<Database>(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!);
  await admin.auth.admin.deleteUser(userId);
});

test("kaynaklı soru-cevap citation, Axe ve console doğrulaması", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await page.goto("/auth/login");
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Şifre").fill(password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/documents/ask");
  await expect(page.getByRole("heading", { name: "Belgelerine soru sor" })).toBeVisible();
  await page.getByLabel(/RAG Algoritma Kaynağı/).check();
  await page.getByLabel("Sorun").fill("Dijkstra hangi ağırlıklarla çalışır?");
  const askAxe = await new AxeBuilder({ page }).analyze();
  expect(askAxe.violations).toEqual([]);
  await page.getByRole("button", { name: "Kaynaklarda ara" }).click();
  await expect(page.getByText(/Seçili kaynaklara göre:/)).toBeVisible({ timeout: 20_000 });
  await expect(page).toHaveURL(/\/rag\/conversations\/[0-9a-f-]+$/, { timeout: 20_000 });
  const sourceLink = page.getByRole("link", { name: "Sayfa 1" });
  await expect(sourceLink).toBeVisible();
  await expect(sourceLink).toHaveAttribute("href", `/documents/${documentId}#chunk-${chunkId}`);
  const conversationAxe = await new AxeBuilder({ page }).analyze();
  expect(conversationAxe.violations).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
