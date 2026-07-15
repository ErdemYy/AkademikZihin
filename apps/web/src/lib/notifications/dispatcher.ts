import "server-only";

import { createHash } from "node:crypto";

import type { Database } from "@akademikzihin/shared-types";

import { createAdminClient } from "@/lib/supabase/admin";

import { loadPushToken, revokePushDevice } from "./device-vault";
import type { EmailProvider, PushProvider } from "./providers";
import { createEmailProvider, createPushProvider, NotificationProviderError } from "./providers";
import { isInQuietHours, renderNotificationEmail } from "./templates";

type Notification = Database["public"]["Tables"]["notifications"]["Row"];
type Preferences = Database["public"]["Tables"]["notification_preferences"]["Row"];

export const retryDelaySeconds = (attempt: number): number =>
  Math.min(3600, 30 * 2 ** Math.max(0, attempt - 1));

export const isNotificationTypeEnabled = (type: string, preferences: Preferences): boolean => {
  if (type === "daily_summary") return preferences.daily_summary_enabled;
  if (type === "evening_review") return preferences.evening_summary_enabled;
  if (type === "assignment_reminder") return preferences.assignment_reminders_enabled;
  if (type === "exam_reminder") return preferences.exam_reminders_enabled;
  return true;
};

const destinationKey = (value: string): string => createHash("sha256").update(value).digest("hex");

const delivery = async (
  notification: Notification,
  channel: "email" | "push",
  key: string,
  pushDeviceId: string | null,
) => {
  const admin = createAdminClient();
  const row = {
    channel,
    destination_key: key,
    notification_id: notification.id,
    push_device_id: pushDeviceId,
    user_id: notification.user_id,
  };
  const { error: insertError } = await admin.from("notification_deliveries").upsert(row, {
    ignoreDuplicates: true,
    onConflict: "notification_id,channel,destination_key",
  });
  if (insertError) throw insertError;
  const { data, error } = await admin
    .from("notification_deliveries")
    .select("*")
    .eq("notification_id", notification.id)
    .eq("channel", channel)
    .eq("destination_key", key)
    .single();
  if (error) throw error;
  return data;
};

const recordDeliveryFailure = async (
  id: string,
  attemptCount: number,
  error: NotificationProviderError,
  now: Date,
): Promise<void> => {
  const retryAt = error.retryable
    ? new Date(now.getTime() + retryDelaySeconds(attemptCount) * 1000).toISOString()
    : null;
  const { error: updateError } = await createAdminClient()
    .from("notification_deliveries")
    .update({
      provider_error_code: error.code,
      retry_at: retryAt,
      status: "failed",
    })
    .eq("id", id);
  if (updateError) throw updateError;
};

const complete = async (
  notification: Notification,
  workerId: string,
  status: "cancelled" | "failed" | "partially_sent" | "pending" | "sent",
  errorCode?: string,
  retryAt?: Date,
): Promise<void> => {
  const optional = {
    ...(errorCode ? { p_error_code: errorCode } : {}),
    ...(retryAt ? { p_retry_at: retryAt.toISOString() } : {}),
  };
  const { data, error } = await createAdminClient().rpc("complete_notification_dispatch", {
    ...optional,
    p_notification_id: notification.id,
    p_status: status,
    p_worker_id: workerId,
  });
  if (error) throw error;
  if (!data) throw new Error("NOTIFICATION_LOCK_LOST");
};

const normalizeProviderError = (error: unknown): NotificationProviderError =>
  error instanceof NotificationProviderError
    ? error
    : new NotificationProviderError("NOTIFICATION_PROVIDER_UNEXPECTED", true);

export const dispatchClaimedNotification = async (
  notification: Notification,
  workerId: string,
  options: { emailProvider?: EmailProvider; now?: Date; pushProvider?: PushProvider } = {},
): Promise<void> => {
  const now = options.now ?? new Date();
  const admin = createAdminClient();
  const [{ data: profile, error: profileError }, { data: preferences, error: preferencesError }] =
    await Promise.all([
      admin.from("profiles").select("email,timezone").eq("id", notification.user_id).single(),
      admin
        .from("notification_preferences")
        .select("*")
        .eq("user_id", notification.user_id)
        .single(),
    ]);
  if (profileError || preferencesError || !profile || !preferences) {
    await complete(notification, workerId, "failed", "NOTIFICATION_USER_SETTINGS_MISSING");
    return;
  }
  if (!isNotificationTypeEnabled(notification.notification_type, preferences)) {
    await complete(notification, workerId, "cancelled", "NOTIFICATION_PREFERENCE_DISABLED");
    return;
  }
  if (
    notification.priority !== "critical" &&
    isInQuietHours(
      now,
      profile.timezone,
      preferences.quiet_hours_start,
      preferences.quiet_hours_end,
    )
  ) {
    await complete(
      notification,
      workerId,
      "pending",
      "NOTIFICATION_QUIET_HOURS",
      new Date(now.getTime() + 15 * 60_000),
    );
    return;
  }

  let sent = 0;
  let permanentFailures = 0;
  let retryableFailures = 0;
  let destinations = 0;
  if (notification.channels.includes("email") && preferences.email_enabled && profile.email) {
    destinations += 1;
    const current = await delivery(notification, "email", destinationKey(profile.email), null);
    if (current.status === "sent") sent += 1;
    else {
      const attemptCount = current.attempt_count + 1;
      await admin
        .from("notification_deliveries")
        .update({ attempt_count: attemptCount, status: "processing" })
        .eq("id", current.id);
      try {
        const rendered = renderNotificationEmail({
          body: notification.body,
          scheduledAt: new Date(notification.scheduled_at),
          timezone: profile.timezone,
          title: notification.title,
        });
        const result = await (options.emailProvider ?? createEmailProvider()).sendEmail({
          ...rendered,
          to: profile.email,
        });
        const { error } = await admin
          .from("notification_deliveries")
          .update({
            provider_error_code: null,
            provider_message_id: result.messageId,
            retry_at: null,
            sent_at: now.toISOString(),
            status: "sent",
          })
          .eq("id", current.id);
        if (error) throw error;
        sent += 1;
      } catch (error) {
        const providerError = normalizeProviderError(error);
        await recordDeliveryFailure(current.id, attemptCount, providerError, now);
        if (providerError.retryable) retryableFailures += 1;
        else permanentFailures += 1;
      }
    }
  }

  if (notification.channels.includes("push") && preferences.push_enabled) {
    const { data: devices, error } = await admin
      .from("push_devices")
      .select("id,token_fingerprint")
      .eq("user_id", notification.user_id)
      .eq("is_active", true);
    if (error) throw error;
    for (const device of devices) {
      destinations += 1;
      const current = await delivery(notification, "push", device.token_fingerprint, device.id);
      if (current.status === "sent") {
        sent += 1;
        continue;
      }
      const attemptCount = current.attempt_count + 1;
      await admin
        .from("notification_deliveries")
        .update({ attempt_count: attemptCount, status: "processing" })
        .eq("id", current.id);
      try {
        const token = await loadPushToken(device.id);
        if (!token) throw new NotificationProviderError("PUSH_TOKEN_MISSING", false, true);
        const result = await (options.pushProvider ?? createPushProvider()).sendPush({
          body: notification.body,
          data: {
            entityId: notification.related_entity_id ?? "",
            entityType: notification.related_entity_type ?? "notification",
            notificationId: notification.id,
          },
          title: notification.title,
          token,
        });
        const { error: updateError } = await admin
          .from("notification_deliveries")
          .update({
            provider_error_code: null,
            provider_message_id: result.messageId,
            retry_at: null,
            sent_at: now.toISOString(),
            status: "sent",
          })
          .eq("id", current.id);
        if (updateError) throw updateError;
        sent += 1;
      } catch (error) {
        const providerError = normalizeProviderError(error);
        await recordDeliveryFailure(current.id, attemptCount, providerError, now);
        if (providerError.invalidDestination)
          await revokePushDevice(notification.user_id, device.id);
        if (providerError.retryable) retryableFailures += 1;
        else permanentFailures += 1;
      }
    }
  }

  if (destinations === 0) {
    await complete(notification, workerId, "cancelled", "NOTIFICATION_NO_ENABLED_DESTINATION");
  } else if (retryableFailures > 0) {
    await complete(
      notification,
      workerId,
      "failed",
      "NOTIFICATION_RETRYABLE_DELIVERY_FAILURE",
      new Date(now.getTime() + retryDelaySeconds(notification.attempt_count) * 1000),
    );
  } else if (sent > 0 && permanentFailures > 0) {
    await complete(notification, workerId, "partially_sent", "NOTIFICATION_PARTIAL_DELIVERY");
  } else if (sent > 0) {
    await complete(notification, workerId, "sent");
  } else {
    await complete(notification, workerId, "failed", "NOTIFICATION_PERMANENT_DELIVERY_FAILURE");
  }
};

export const dispatchNotificationBatch = async (workerId: string, batchSize = 20) => {
  const { data, error } = await createAdminClient().rpc("claim_due_notifications", {
    p_batch_size: batchSize,
    p_lock_timeout_seconds: 300,
    p_worker_id: workerId,
  });
  if (error) throw error;
  const results = [];
  for (const notification of data) {
    try {
      await dispatchClaimedNotification(notification, workerId);
      results.push({ id: notification.id, ok: true });
    } catch {
      await complete(notification, workerId, "failed", "NOTIFICATION_DISPATCH_UNEXPECTED").catch(
        () => undefined,
      );
      results.push({ id: notification.id, ok: false });
    }
  }
  return results;
};
