"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

const goalTypes = new Set([
  "weekly_study_minutes",
  "assignment_completion_rate",
  "quiz_accuracy",
  "course_study_minutes",
  "attendance_limit",
]);

export async function generateWeeklyReportAction(formData: FormData) {
  await requireAuthenticatedUser();
  const reference = String(formData.get("reference_date") ?? new Date().toISOString().slice(0, 10));
  const { data, error } = await (
    await createClient()
  ).rpc("generate_weekly_report", {
    p_reference_date: reference,
  });
  if (error || !data) throw error ?? new Error("WEEKLY_REPORT_FAILED");
  redirect(`/reports/weekly/${data}`);
}

export async function createAcademicGoalAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const goalType = String(formData.get("goal_type") ?? "");
  const targetValue = Number(formData.get("target_value"));
  const periodStart = String(formData.get("period_start") ?? "");
  const periodEnd = String(formData.get("period_end") ?? "");
  const courseId = String(formData.get("course_id") ?? "") || null;
  if (
    !goalTypes.has(goalType) ||
    !Number.isFinite(targetValue) ||
    targetValue < 0 ||
    !periodStart ||
    !periodEnd
  )
    throw new Error("INVALID_GOAL");
  if (goalType === "course_study_minutes" && !courseId) throw new Error("COURSE_REQUIRED");
  const { error } = await (await createClient()).from("academic_goals").insert({
    course_id: courseId,
    goal_type: goalType,
    period_end: periodEnd,
    period_start: periodStart,
    target_value: targetValue,
    user_id: user.id,
  });
  if (error) throw error;
  revalidatePath("/goals");
  revalidatePath("/analytics");
}

export async function cancelAcademicGoalAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const goalId = String(formData.get("goal_id") ?? "");
  const { error } = await (
    await createClient()
  )
    .from("academic_goals")
    .update({ status: "cancelled" })
    .eq("id", goalId)
    .eq("user_id", user.id);
  if (error) throw error;
  revalidatePath("/goals");
}
