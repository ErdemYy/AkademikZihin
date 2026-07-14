"use server";

import { revalidatePath } from "next/cache";

import { assertCourseOwnership } from "@/features/courses/queries";
import type { ActionState } from "@/lib/action-state";
import { errorState, successState, validationErrorState } from "@/lib/action-state";
import { localDateTimeToUtc } from "@/lib/date-time";
import { toSafeMessage } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

import { examIdSchema, examSchema } from "./schemas";

async function saveExam(formData: FormData, id?: string): Promise<ActionState> {
  const parsed = examSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return validationErrorState(parsed.error);
  try {
    const user = await requireAuthenticatedUser();
    await assertCourseOwnership(parsed.data.course_id, user.id);
    const payload = { ...parsed.data, exam_at: localDateTimeToUtc(parsed.data.exam_at) };
    const supabase = await createClient();
    const { error } = id
      ? await supabase.from("exams").update(payload).eq("id", id).eq("user_id", user.id)
      : await supabase.from("exams").insert({ ...payload, user_id: user.id });
    if (error) throw error;
    revalidatePath("/exams");
    revalidatePath("/dashboard");
    return successState(id ? "Sınav güncellendi." : "Sınav eklendi.");
  } catch (error) {
    return errorState(toSafeMessage(error));
  }
}

export async function createExamAction(_state: ActionState, formData: FormData) {
  return saveExam(formData);
}
export async function updateExamAction(_state: ActionState, formData: FormData) {
  const id = examIdSchema.safeParse(formData.get("id"));
  return id.success ? saveExam(formData, id.data) : errorState("Geçersiz sınav kimliği.");
}
export async function deleteExamAction(formData: FormData): Promise<void> {
  const id = examIdSchema.parse(formData.get("id"));
  const user = await requireAuthenticatedUser();
  const supabase = await createClient();
  const { error } = await supabase.from("exams").delete().eq("id", id).eq("user_id", user.id);
  if (error) throw error;
  revalidatePath("/exams");
  revalidatePath("/dashboard");
}
