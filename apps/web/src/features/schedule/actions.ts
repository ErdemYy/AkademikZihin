"use server";

import { revalidatePath } from "next/cache";

import { assertCourseOwnership } from "@/features/courses/queries";
import type { ActionState } from "@/lib/action-state";
import { errorState, successState, validationErrorState } from "@/lib/action-state";
import { toSafeMessage } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

import { hasScheduleOverlap } from "./queries";
import { scheduleIdSchema, scheduleSchema } from "./schemas";

async function saveSchedule(formData: FormData, id?: string): Promise<ActionState> {
  const parsed = scheduleSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return validationErrorState(parsed.error);
  try {
    const user = await requireAuthenticatedUser();
    await assertCourseOwnership(parsed.data.course_id, user.id);
    if (
      await hasScheduleOverlap({
        day: parsed.data.day_of_week,
        end: parsed.data.end_time,
        excludeId: id,
        start: parsed.data.start_time,
        userId: user.id,
      })
    )
      return errorState(
        "Bu saat aralığında başka bir dersiniz var. Çakışmayı giderip yeniden deneyin.",
      );
    const supabase = await createClient();
    const payload = { ...parsed.data, user_id: user.id };
    const { error } = id
      ? await supabase
          .from("course_schedules")
          .update(parsed.data)
          .eq("id", id)
          .eq("user_id", user.id)
      : await supabase.from("course_schedules").insert(payload);
    if (error) throw error;
    revalidatePath("/schedule");
    return successState(id ? "Program kaydı güncellendi." : "Program kaydı eklendi.");
  } catch (error) {
    return errorState(toSafeMessage(error));
  }
}

export async function createScheduleAction(_state: ActionState, formData: FormData) {
  return saveSchedule(formData);
}
export async function updateScheduleAction(_state: ActionState, formData: FormData) {
  const id = scheduleIdSchema.safeParse(formData.get("id"));
  return id.success ? saveSchedule(formData, id.data) : errorState("Geçersiz program kaydı.");
}
export async function deleteScheduleAction(formData: FormData): Promise<void> {
  const id = scheduleIdSchema.parse(formData.get("id"));
  const user = await requireAuthenticatedUser();
  const supabase = await createClient();
  const { error } = await supabase
    .from("course_schedules")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) throw error;
  revalidatePath("/schedule");
}
