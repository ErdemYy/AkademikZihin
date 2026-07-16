"use server";

import { revalidatePath } from "next/cache";

import type { ActionState } from "@/lib/action-state";
import { errorState, successState, validationErrorState } from "@/lib/action-state";
import { toSafeMessage } from "@/lib/errors";
import { dispatchNotificationBatch } from "@/lib/notifications/dispatcher";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

import { preferencesSchema, profileSchema } from "./schemas";

export async function sendTestNotificationAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const channel = formData.get("channel");
  if (channel !== "email" && channel !== "push") return errorState("Geçersiz bildirim kanalı.");
  try {
    const user = await requireAuthenticatedUser();
    await enforceRateLimit({
      failMode: "closed",
      limit: 3,
      scope: "notifications.test",
      userId: user.id,
      windowSeconds: 300,
    });
    const idempotencyKey = `settings-test:${channel}:${crypto.randomUUID()}`;
    const { error } = await createAdminClient()
      .from("notifications")
      .insert({
        body: `${channel === "email" ? "E-posta" : "Push"} bildirim kanalınız çalışıyor.`,
        channels: [channel],
        idempotency_key: idempotencyKey,
        notification_type: "test",
        scheduled_at: new Date().toISOString(),
        title: "AkademikZihin test bildirimi",
        user_id: user.id,
      });
    if (error) throw error;
    const result = await dispatchNotificationBatch(`settings:${crypto.randomUUID()}`, 1);
    if (!result[0]?.ok) throw new Error("TEST_NOTIFICATION_FAILED");
    return successState(`${channel === "email" ? "Test e-postası" : "Test push"} işlendi.`);
  } catch (error) {
    return errorState(toSafeMessage(error));
  }
}

export async function updateProfileAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = profileSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return validationErrorState(parsed.error);
  try {
    const user = await requireAuthenticatedUser();
    const supabase = await createClient();
    const { error } = await supabase.from("profiles").update(parsed.data).eq("id", user.id);
    if (error) throw error;
    const { error: authError } = await supabase.auth.updateUser({
      data: { full_name: parsed.data.full_name },
    });
    if (authError) throw authError;
    revalidatePath("/settings");
    revalidatePath("/dashboard");
    return successState("Profil ayarları kaydedildi.");
  } catch (error) {
    return errorState(toSafeMessage(error));
  }
}

export async function updatePreferencesAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const values = {
    assignment_reminders_enabled: formData.has("assignment_reminders_enabled"),
    daily_summary_enabled: formData.has("daily_summary_enabled"),
    email_enabled: formData.has("email_enabled"),
    evening_summary_enabled: formData.has("evening_summary_enabled"),
    exam_reminders_enabled: formData.has("exam_reminders_enabled"),
    push_enabled: formData.has("push_enabled"),
    quiet_hours_end: formData.get("quiet_hours_end"),
    quiet_hours_start: formData.get("quiet_hours_start"),
    telegram_enabled: formData.has("telegram_enabled"),
  };
  const parsed = preferencesSchema.safeParse(values);
  if (!parsed.success) return validationErrorState(parsed.error);
  try {
    const user = await requireAuthenticatedUser();
    const supabase = await createClient();
    const { error } = await supabase
      .from("notification_preferences")
      .update(parsed.data)
      .eq("user_id", user.id);
    if (error) throw error;
    revalidatePath("/settings");
    return successState("Bildirim tercihleri kaydedildi.");
  } catch (error) {
    return errorState(toSafeMessage(error));
  }
}
