import "server-only";

import { mapSupabaseError } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

const WEEKDAY_INDEX: Readonly<Record<string, number>> = {
  Fri: 5,
  Mon: 1,
  Sat: 6,
  Sun: 0,
  Thu: 4,
  Tue: 2,
  Wed: 3,
};

export async function getDashboardData() {
  const user = await requireAuthenticatedUser();
  const supabase = await createClient();
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, timezone")
    .eq("id", user.id)
    .single();
  if (profileError) throw mapSupabaseError(profileError);
  const timeZone = profile.timezone || "Europe/Istanbul";
  const weekday =
    WEEKDAY_INDEX[
      new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(new Date())
    ] ?? 1;
  const now = new Date().toISOString();
  const [courses, schedules, assignments, exams] = await Promise.all([
    supabase
      .from("courses")
      .select("id", { count: "exact" })
      .eq("user_id", user.id)
      .eq("is_active", true),
    supabase
      .from("course_schedules")
      .select("*, courses(name, code, color)")
      .eq("user_id", user.id)
      .eq("day_of_week", weekday)
      .order("start_time"),
    supabase
      .from("assignments")
      .select("*, courses(name, code, color)")
      .eq("user_id", user.id)
      .not("status", "in", "(completed,cancelled)")
      .order("due_at", { ascending: true, nullsFirst: false })
      .limit(5),
    supabase
      .from("exams")
      .select("*, courses(name, code, color)")
      .eq("user_id", user.id)
      .gte("exam_at", now)
      .order("exam_at")
      .limit(5),
  ]);
  for (const result of [courses, schedules, assignments, exams])
    if (result.error) throw mapSupabaseError(result.error);
  return {
    assignmentItems: assignments.data ?? [],
    courseCount: courses.count ?? 0,
    examItems: exams.data ?? [],
    fullName: profile.full_name ?? user.email ?? "Öğrenci",
    scheduleItems: schedules.data ?? [],
    timeZone,
  };
}
