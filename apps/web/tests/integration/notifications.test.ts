// @vitest-environment node

import type { Database } from "@akademikzihin/shared-types";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { registerPushDevice } from "../../src/lib/notifications/device-vault";
import { dispatchClaimedNotification } from "../../src/lib/notifications/dispatcher";
import { resetNotificationEnvironmentForTests } from "../../src/lib/notifications/env";
import { NotificationProviderError } from "../../src/lib/notifications/providers";
import { createDailySummary, createEveningReview } from "../../src/lib/notifications/summaries";
import { loadLocalSupabaseTestEnvironment } from "../helpers/local-supabase";

type Client = SupabaseClient<Database>;
let admin: Client;
let userId = "";
const email = `faz7-${Date.now()}@example.invalid`;

describe.sequential("FAZ 7 bildirim entegrasyonu", () => {
  beforeAll(async () => {
    const local = loadLocalSupabaseTestEnvironment();
    Object.assign(process.env, {
      EMAIL_API_BASE_URL: "http://127.0.0.1:4030/email/",
      EMAIL_FROM: "bildirim@example.test",
      EMAIL_PROVIDER: "mock",
      EMAIL_PROVIDER_API_KEY: "mock-email-provider-key",
      FCM_API_BASE_URL: "http://127.0.0.1:4030/fcm/v1/",
      FCM_PROVIDER: "mock",
      FIREBASE_CLIENT_EMAIL: "firebase@example.test",
      FIREBASE_PRIVATE_KEY: "mock-private-key-value",
      FIREBASE_PROJECT_ID: "mock-project",
      FIREBASE_TOKEN_URL: "http://127.0.0.1:4030/token",
      N8N_NOTIFICATION_GATEWAY_JWT_AUDIENCE: "akademikzihin-notification-gateway",
      N8N_NOTIFICATION_GATEWAY_JWT_ISSUER: "akademikzihin-n8n",
      N8N_NOTIFICATION_GATEWAY_JWT_SECRET: "notification-gateway-integration-secret-32",
      N8N_NOTIFICATION_GATEWAY_JWT_TTL_SECONDS: "60",
      NOTIFICATION_REQUEST_TIMEOUT_MS: "500",
      NOTIFICATION_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 4).toString("base64url"),
      NOTIFICATION_TOKEN_ENCRYPTION_KEY_VERSION: "1",
      SUPABASE_SERVICE_ROLE_KEY: local.SUPABASE_SERVICE_ROLE_KEY,
      SUPABASE_URL: local.SUPABASE_URL,
    });
    resetNotificationEnvironmentForTests();
    admin = createClient<Database>(local.SUPABASE_URL!, local.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const created = await admin.auth.admin.createUser({ email, email_confirm: true });
    if (created.error) throw created.error;
    userId = created.data.user.id;
  });

  afterAll(async () => {
    if (userId) await admin.auth.admin.deleteUser(userId);
  });

  it("daily ve evening kayıtlarını gün bazında idempotent oluşturur", async () => {
    const now = new Date("2026-07-15T09:00:00Z");
    await expect(createDailySummary(userId, now)).resolves.toMatchObject({ created: true });
    await expect(createDailySummary(userId, now)).resolves.toMatchObject({ created: false });
    await expect(createEveningReview(userId, now)).resolves.toMatchObject({ created: true });
    await expect(createEveningReview(userId, now)).resolves.toMatchObject({ created: false });
    await admin.from("notifications").update({ status: "cancelled" }).eq("user_id", userId);
  });

  it("email başarı + invalid push sonucunu partial kaydeder ve cihazı revoke eder", async () => {
    const deviceId = await registerPushDevice({
      platform: "mock",
      token: `integration-fcm-token-${crypto.randomUUID()}`,
      userId,
    });
    const inserted = await admin
      .from("notifications")
      .insert({
        body: "Kanal sonuçları ayrı izlenir.",
        idempotency_key: `partial:${crypto.randomUUID()}`,
        notification_type: "test",
        title: "Partial fixture",
        user_id: userId,
      })
      .select("id")
      .single();
    expect(inserted.error).toBeNull();
    const claimed = await admin.rpc("claim_due_notifications", {
      p_batch_size: 1,
      p_lock_timeout_seconds: 300,
      p_worker_id: "integration-partial",
    });
    expect(claimed.error).toBeNull();
    await dispatchClaimedNotification(claimed.data![0]!, "integration-partial", {
      emailProvider: { sendEmail: async () => ({ messageId: "email-success" }) },
      now: new Date("2026-07-15T09:00:00Z"),
      pushProvider: {
        sendPush: async () => {
          throw new NotificationProviderError("PUSH_TOKEN_INVALID", false, true);
        },
      },
    });
    const [notification, deliveries, device] = await Promise.all([
      admin.from("notifications").select("status").eq("id", inserted.data!.id).single(),
      admin
        .from("notification_deliveries")
        .select("channel,status")
        .eq("notification_id", inserted.data!.id),
      admin.from("push_devices").select("is_active").eq("id", deviceId).single(),
    ]);
    expect(notification.data?.status).toBe("partially_sent");
    expect(deliveries.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ channel: "email", status: "sent" }),
        expect.objectContaining({ channel: "push", status: "failed" }),
      ]),
    );
    expect(device.data?.is_active).toBe(false);
  });

  it("retryable email hatasını backoff ile failed bırakır", async () => {
    const inserted = await admin
      .from("notifications")
      .insert({
        body: "Retry fixture",
        channels: ["email"],
        idempotency_key: `retry:${crypto.randomUUID()}`,
        notification_type: "test",
        title: "Retry fixture",
        user_id: userId,
      })
      .select("id")
      .single();
    const claimed = await admin.rpc("claim_due_notifications", {
      p_batch_size: 1,
      p_lock_timeout_seconds: 300,
      p_worker_id: "integration-retry",
    });
    await dispatchClaimedNotification(claimed.data![0]!, "integration-retry", {
      emailProvider: {
        sendEmail: async () => {
          throw new NotificationProviderError("NOTIFICATION_RATE_LIMITED", true);
        },
      },
      now: new Date("2026-07-15T09:00:00Z"),
    });
    const result = await admin
      .from("notifications")
      .select("available_at,status")
      .eq("id", inserted.data!.id)
      .single();
    expect(result.data?.status).toBe("failed");
    expect(new Date(result.data!.available_at).getTime()).toBeGreaterThan(
      new Date("2026-07-15T09:00:00Z").getTime(),
    );
    await admin.from("notifications").update({ status: "cancelled" }).eq("id", inserted.data!.id);
  });

  it("kullanıcı kanalları kapattığında provider çağırmadan iptal eder", async () => {
    await admin
      .from("notification_preferences")
      .update({ email_enabled: false, push_enabled: false })
      .eq("user_id", userId);
    const inserted = await admin
      .from("notifications")
      .insert({
        body: "Tercih fixture",
        idempotency_key: `preferences:${crypto.randomUUID()}`,
        notification_type: "test",
        title: "Tercih fixture",
        user_id: userId,
      })
      .select("id")
      .single();
    const claimed = await admin.rpc("claim_due_notifications", {
      p_batch_size: 1,
      p_lock_timeout_seconds: 300,
      p_worker_id: "integration-preferences",
    });
    await dispatchClaimedNotification(claimed.data![0]!, "integration-preferences", {
      emailProvider: { sendEmail: vi.fn() },
      now: new Date("2026-07-15T09:00:00Z"),
      pushProvider: { sendPush: vi.fn() },
    });
    const result = await admin
      .from("notifications")
      .select("status")
      .eq("id", inserted.data!.id)
      .single();
    expect(result.data?.status).toBe("cancelled");
    expect(
      (
        await admin
          .from("notification_deliveries")
          .select("id", { count: "exact", head: true })
          .eq("notification_id", inserted.data!.id)
      ).count,
    ).toBe(0);
  });
});
