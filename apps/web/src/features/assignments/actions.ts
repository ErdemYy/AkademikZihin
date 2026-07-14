"use server";

import { revalidatePath } from "next/cache";

import { assertCourseOwnership } from "@/features/courses/queries";
import type { ActionState } from "@/lib/action-state";
import { errorState, successState, validationErrorState } from "@/lib/action-state";
import { localDateTimeToUtc } from "@/lib/date-time";
import { toSafeMessage } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

import { assignmentIdSchema, assignmentSchema, assignmentStatusSchema } from "./schemas";
import { type AssignmentStatus, canTransitionAssignment } from "./transitions";

async function saveAssignment(formData: FormData, id?: string): Promise<ActionState> {
  const parsed = assignmentSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return validationErrorState(parsed.error);
  try {
    const user = await requireAuthenticatedUser();
    if (parsed.data.course_id) await assertCourseOwnership(parsed.data.course_id, user.id);
    const supabase = await createClient();
    if (id) {
      const { data: current, error: readError } = await supabase
        .from("assignments")
        .select("status")
        .eq("id", id)
        .eq("user_id", user.id)
        .maybeSingle();
      if (readError) throw readError;
      if (!current) return errorState("Ödev bulunamadı.");
      if (
        current.status !== parsed.data.status &&
        !canTransitionAssignment(
          current.status as AssignmentStatus,
          parsed.data.status as AssignmentStatus,
        )
      )
        return errorState("Bu ödev durum geçişine izin verilmiyor.");
    }
    const payload = {
      ...parsed.data,
      due_at: parsed.data.due_at ? localDateTimeToUtc(parsed.data.due_at) : null,
    };
    const { error } = id
      ? await supabase.from("assignments").update(payload).eq("id", id).eq("user_id", user.id)
      : await supabase
          .from("assignments")
          .insert({ ...payload, source_type: "manual", user_id: user.id });
    if (error) throw error;
    revalidatePath("/assignments");
    revalidatePath("/dashboard");
    return successState(id ? "Ödev güncellendi." : "Ödev eklendi.");
  } catch (error) {
    return errorState(toSafeMessage(error));
  }
}

export async function createAssignmentAction(_state: ActionState, formData: FormData) {
  return saveAssignment(formData);
}
export async function updateAssignmentAction(_state: ActionState, formData: FormData) {
  const id = assignmentIdSchema.safeParse(formData.get("id"));
  return id.success ? saveAssignment(formData, id.data) : errorState("Geçersiz ödev kimliği.");
}
export async function updateAssignmentStatusAction(formData: FormData): Promise<void> {
  const id = assignmentIdSchema.parse(formData.get("id"));
  const status = assignmentStatusSchema.parse(formData.get("status"));
  const user = await requireAuthenticatedUser();
  const supabase = await createClient();
  const { data: current, error: readError } = await supabase
    .from("assignments")
    .select("status")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (readError) throw readError;
  if (!current || !canTransitionAssignment(current.status as AssignmentStatus, status))
    throw new Error("INVALID_ASSIGNMENT_TRANSITION");
  const payload = status === "completed" ? { progress_percent: 100, status } : { status };
  const { error } = await supabase
    .from("assignments")
    .update(payload)
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) throw error;
  revalidatePath("/assignments");
  revalidatePath("/dashboard");
}
export async function deleteAssignmentAction(formData: FormData): Promise<void> {
  const id = assignmentIdSchema.parse(formData.get("id"));
  const user = await requireAuthenticatedUser();
  const supabase = await createClient();
  const { error } = await supabase.from("assignments").delete().eq("id", id).eq("user_id", user.id);
  if (error) throw error;
  revalidatePath("/assignments");
  revalidatePath("/dashboard");
}
