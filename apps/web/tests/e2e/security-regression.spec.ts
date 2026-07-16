import type { Database } from "@akademikzihin/shared-types";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { loadLocalSupabaseTestEnvironment } from "../helpers/local-supabase";

const marker = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
const email = `security-e2e-${marker}@example.invalid`;
const password = `Security-${crypto.randomUUID()}-9z`;
let userId: string | undefined;

const createAdmin = () => {
  const environment = loadLocalSupabaseTestEnvironment();
  return createClient<Database>(environment.SUPABASE_URL!, environment.SUPABASE_SERVICE_ROLE_KEY!);
};

test.beforeAll(async () => {
  const admin = createAdmin();
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error || !created.data.user) throw created.error ?? new Error("E2E_USER_FAILED");
  userId = created.data.user.id;
});

test.afterAll(async () => {
  if (!userId) return;
  await createAdmin().auth.admin.deleteUser(userId);
});

test("sahte JWT internal gateway uçlarında reddedilir", async ({ request }) => {
  const forgedHeaders = {
    Authorization: "Bearer forged.jwt.value",
    "Content-Type": "application/json",
    "X-Request-Id": crypto.randomUUID(),
  };
  const responses = await Promise.all([
    request.post("/api/internal/notifications/dispatch", {
      data: {},
      headers: forgedHeaders,
    }),
    request.post(`/api/internal/calendar/connections/${crypto.randomUUID()}/inbound`, {
      data: { forceFull: false },
      headers: forgedHeaders,
    }),
  ]);
  for (const response of responses) {
    expect([401, 403]).toContain(response.status());
    expect(await response.text()).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  }
});

test("veri dışa aktarma ve silme yeniden kimlik doğrulaması güvenli çalışır", async ({ page }) => {
  await page.goto("/auth/login");
  await page.getByLabel("E-posta").fill(email);
  await page.getByLabel("Şifre").fill(password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/settings/security");
  await page.getByRole("button", { name: "JSON dışa aktarma iste" }).click();
  await expect(page).toHaveURL(/updated=export/);
  await expect
    .poll(async () => {
      const result = await createAdmin()
        .from("data_export_requests")
        .select("status")
        .eq("user_id", userId!)
        .single();
      return result.data?.status;
    })
    .toBe("ready");
  await page.reload();
  await expect(page.getByRole("button", { name: "Güvenli bağlantıyla indir" })).toBeVisible();

  await page.getByRole("button", { name: "Silme talebi oluştur" }).click();
  await page.getByLabel("Onay için mevcut şifre").fill(password);
  await page.getByRole("button", { name: "Kimliğimi doğrula ve silmeyi planla" }).click();
  await expect(page).toHaveURL(/\/auth\/login\?accountDeletion=scheduled$/);
});
