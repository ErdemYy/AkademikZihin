"use server";
import { revalidatePath } from "next/cache";

import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export async function saveGradeComponentAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const courseId = String(formData.get("course_id"));
  const { error } = await (
    await createClient()
  )
    .from("grade_components")
    .insert({
      user_id: user.id,
      course_id: courseId,
      name: String(formData.get("name")),
      category: String(formData.get("category")),
      weight: Number(formData.get("weight")),
      max_score: Number(formData.get("max_score")),
      earned_score: formData.get("earned_score") ? Number(formData.get("earned_score")) : null,
    });
  if (error) throw error;
  revalidatePath(`/grades/${courseId}`);
}
export async function saveAttendanceAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const courseId = String(formData.get("course_id"));
  const { error } = await (
    await createClient()
  )
    .from("attendance_records")
    .upsert(
      {
        user_id: user.id,
        course_id: courseId,
        attendance_date: String(formData.get("date")),
        status: String(formData.get("status")),
      },
      { onConflict: "user_id,course_id,attendance_date" },
    );
  if (error) throw error;
  revalidatePath(`/attendance/${courseId}`);
  revalidatePath("/attendance");
}
