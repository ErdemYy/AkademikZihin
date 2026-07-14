import "server-only";

import { mapSupabaseError } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export async function listSchedules() {
  const user = await requireAuthenticatedUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("course_schedules")
    .select("*, courses(name, code, color)")
    .eq("user_id", user.id)
    .order("day_of_week")
    .order("start_time");
  if (error) throw mapSupabaseError(error);
  return data;
}

export async function hasScheduleOverlap(input: {
  day: number;
  end: string;
  excludeId?: string | undefined;
  start: string;
  userId: string;
}) {
  const supabase = await createClient();
  let query = supabase
    .from("course_schedules")
    .select("id")
    .eq("user_id", input.userId)
    .eq("day_of_week", input.day)
    .lt("start_time", input.end)
    .gt("end_time", input.start)
    .limit(1);
  if (input.excludeId) query = query.neq("id", input.excludeId);
  const { data, error } = await query;
  if (error) throw mapSupabaseError(error);
  return data.length > 0;
}
