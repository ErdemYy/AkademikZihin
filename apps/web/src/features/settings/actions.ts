"use server";

import { revalidatePath } from "next/cache";

import type { ActionState } from "@/lib/action-state";
import { errorState, successState, validationErrorState } from "@/lib/action-state";
import { toSafeMessage } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

import { preferencesSchema, profileSchema } from "./schemas";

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
