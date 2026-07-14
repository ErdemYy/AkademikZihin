import "server-only";

import { mapSupabaseError } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export async function listExams(courseId?: string) {
  const user = await requireAuthenticatedUser();
  const supabase = await createClient();
  let query = supabase
    .from("exams")
    .select("*, courses(name, code, color)")
    .eq("user_id", user.id)
    .order("exam_at");
  if (courseId) query = query.eq("course_id", courseId);
  const { data, error } = await query;
  if (error) throw mapSupabaseError(error);
  return data;
}
