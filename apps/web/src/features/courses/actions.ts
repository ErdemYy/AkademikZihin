"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { ActionState } from "@/lib/action-state";
import { errorState, successState, validationErrorState } from "@/lib/action-state";
import { toSafeMessage } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

import { assertCourseOwnership } from "./queries";
import { courseIdSchema, courseSchema } from "./schemas";

function parseCourse(formData: FormData) {
  return courseSchema.safeParse(Object.fromEntries(formData.entries()));
}

export async function createCourseAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = parseCourse(formData);
  if (!parsed.success) return validationErrorState(parsed.error);
  try {
    const user = await requireAuthenticatedUser();
    const supabase = await createClient();
    const { error } = await supabase
      .from("courses")
      .insert({ ...parsed.data, attendance_limit_type: "none", user_id: user.id });
    if (error) throw error;
    revalidatePath("/courses");
    return successState("Ders eklendi.");
  } catch (error) {
    return errorState(toSafeMessage(error));
  }
}

export async function updateCourseAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const id = courseIdSchema.safeParse(formData.get("id"));
  const parsed = parseCourse(formData);
  if (!id.success) return errorState("Geçersiz ders kimliği.");
  if (!parsed.success) return validationErrorState(parsed.error);
  try {
    const user = await requireAuthenticatedUser();
    await assertCourseOwnership(id.data, user.id);
    const supabase = await createClient();
    const { error } = await supabase
      .from("courses")
      .update(parsed.data)
      .eq("id", id.data)
      .eq("user_id", user.id);
    if (error) throw error;
    revalidatePath("/courses");
    revalidatePath(`/courses/${id.data}`);
    return successState("Ders güncellendi.");
  } catch (error) {
    return errorState(toSafeMessage(error));
  }
}

export async function toggleCourseAction(formData: FormData): Promise<void> {
  const id = courseIdSchema.parse(formData.get("id"));
  const nextActive = formData.get("is_active") === "true";
  const user = await requireAuthenticatedUser();
  await assertCourseOwnership(id, user.id);
  const supabase = await createClient();
  const { error } = await supabase
    .from("courses")
    .update({ is_active: nextActive })
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) throw error;
  revalidatePath("/courses");
  revalidatePath(`/courses/${id}`);
}

export async function deleteCourseAction(formData: FormData): Promise<void> {
  const id = courseIdSchema.parse(formData.get("id"));
  const user = await requireAuthenticatedUser();
  await assertCourseOwnership(id, user.id);
  const supabase = await createClient();
  const { error } = await supabase.from("courses").delete().eq("id", id).eq("user_id", user.id);
  if (error) throw error;
  revalidatePath("/courses");
  redirect("/courses");
}
