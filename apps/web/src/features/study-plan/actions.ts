"use server";

import { revalidatePath } from "next/cache";

import type { ActionState } from "@/lib/action-state";
import { errorState, successState, validationErrorState } from "@/lib/action-state";
import { toSafeMessage } from "@/lib/errors";
import { generateStudyPlanRequest } from "@/lib/planning/service";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

import { moveStudyTaskSchema, planPeriodSchema, studyPreferencesSchema } from "./schemas";

const refresh = () => {
  revalidatePath("/study-plan");
  revalidatePath("/dashboard");
};

export async function createStudyPlanAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = planPeriodSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return validationErrorState(parsed.error);
  try {
    await requireAuthenticatedUser();
    const supabase = await createClient();
    const { data: requestId, error } = await supabase.rpc("request_study_plan_generation", {
      p_idempotency_key: `web:${parsed.data.period_start}:${crypto.randomUUID()}`,
      p_period_end: parsed.data.period_end,
      p_period_start: parsed.data.period_start,
    });
    if (error) throw error;
    const result = await generateStudyPlanRequest(requestId, `web:${crypto.randomUUID()}`);
    refresh();
    return successState(`${result.taskCount} bloktan oluşan plan onayınıza sunuldu.`);
  } catch (error) {
    return errorState(toSafeMessage(error));
  }
}

export async function updateStudyPreferencesAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = studyPreferencesSchema.safeParse({
    ...Object.fromEntries(formData.entries()),
    auto_reschedule_enabled: formData.has("auto_reschedule_enabled"),
    preferred_days: formData.getAll("preferred_days"),
  });
  if (!parsed.success) return validationErrorState(parsed.error);
  try {
    const user = await requireAuthenticatedUser();
    const { error } = await (
      await createClient()
    )
      .from("study_preferences")
      .update(parsed.data)
      .eq("user_id", user.id);
    if (error) throw error;
    revalidatePath("/study-plan/preferences");
    return successState("Çalışma tercihleri kaydedildi.");
  } catch (error) {
    return errorState(toSafeMessage(error));
  }
}

export async function approveStudyPlanAction(formData: FormData): Promise<void> {
  const planId = String(formData.get("plan_id") ?? "");
  await requireAuthenticatedUser();
  const { data, error } = await (
    await createClient()
  ).rpc("approve_own_study_plan", {
    p_plan_id: planId,
  });
  if (error || !data) throw error ?? new Error("STUDY_PLAN_APPROVAL_FAILED");
  refresh();
}

export async function rejectStudyPlanAction(formData: FormData): Promise<void> {
  const planId = String(formData.get("plan_id") ?? "");
  await requireAuthenticatedUser();
  const { data, error } = await (
    await createClient()
  ).rpc("reject_own_study_plan", {
    p_plan_id: planId,
  });
  if (error || !data) throw error ?? new Error("STUDY_PLAN_REJECTION_FAILED");
  refresh();
}

export async function updateStudyTaskStatusAction(formData: FormData): Promise<void> {
  const taskId = String(formData.get("task_id") ?? "");
  const status = formData.get("status");
  if (status !== "completed" && status !== "reschedule_requested")
    throw new Error("INVALID_STATUS");
  const user = await requireAuthenticatedUser();
  const { error } = await (
    await createClient()
  )
    .from("study_tasks")
    .update({ completed_at: status === "completed" ? new Date().toISOString() : null, status })
    .eq("id", taskId)
    .eq("user_id", user.id);
  if (error) throw error;
  refresh();
}

export async function moveStudyTaskAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = moveStudyTaskSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return validationErrorState(parsed.error);
  try {
    const user = await requireAuthenticatedUser();
    const admin = createAdminClient();
    const start = new Date(parsed.data.scheduled_start);
    const end = new Date(parsed.data.scheduled_end);
    if (start < new Date() || end <= start) throw new Error("STUDY_TASK_INVALID_INTERVAL");
    const { data: task, error: taskError } = await admin
      .from("study_tasks")
      .select("id,user_id,study_plan_id")
      .eq("id", parsed.data.task_id)
      .eq("user_id", user.id)
      .single();
    if (taskError || !task) throw new Error("STUDY_TASK_NOT_FOUND");
    const [taskConflict, busyConflict] = await Promise.all([
      admin
        .from("study_tasks")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .neq("id", task.id)
        .lt("scheduled_start", end.toISOString())
        .gt("scheduled_end", start.toISOString()),
      admin
        .from("calendar_busy_blocks")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .gt("cache_expires_at", new Date().toISOString())
        .lt("starts_at", end.toISOString())
        .gt("ends_at", start.toISOString()),
    ]);
    if ((taskConflict.count ?? 0) > 0 || (busyConflict.count ?? 0) > 0)
      throw new Error("STUDY_TASK_CONFLICT");
    const minutes = Math.round((end.getTime() - start.getTime()) / 60_000);
    const { error } = await admin
      .from("study_tasks")
      .update({
        estimated_minutes: minutes,
        scheduled_end: end.toISOString(),
        scheduled_start: start.toISOString(),
      })
      .eq("id", task.id)
      .eq("user_id", user.id);
    if (error) throw error;
    refresh();
    return successState("Çalışma bloğu taşındı.");
  } catch (error) {
    return errorState(toSafeMessage(error));
  }
}
