import "server-only";

import { mapSupabaseError } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export interface AssignmentFilters {
  readonly course?: string | undefined;
  readonly overdue?: boolean | undefined;
  readonly priority?: string | undefined;
  readonly sort?: "created" | "due" | "priority" | undefined;
  readonly status?: string | undefined;
}

export async function listAssignments(filters: AssignmentFilters = {}) {
  const user = await requireAuthenticatedUser();
  const supabase = await createClient();
  let query = supabase
    .from("assignments")
    .select("*, courses(name, code, color)")
    .eq("user_id", user.id);
  if (filters.course) query = query.eq("course_id", filters.course);
  if (filters.priority) query = query.eq("priority", filters.priority);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.overdue)
    query = query
      .lt("due_at", new Date().toISOString())
      .not("status", "in", "(completed,cancelled)");
  if (filters.sort === "created") query = query.order("created_at", { ascending: false });
  else if (filters.sort === "priority")
    query = query.order("due_at", { ascending: true, nullsFirst: false });
  else query = query.order("due_at", { ascending: true, nullsFirst: false });
  const { data, error } = await query;
  if (error) throw mapSupabaseError(error);
  if (filters.sort !== "priority") return data;
  const priorityRank: Readonly<Record<string, number>> = {
    high: 1,
    low: 3,
    medium: 2,
    urgent: 0,
  };
  return [...data].sort(
    (left, right) => (priorityRank[left.priority] ?? 4) - (priorityRank[right.priority] ?? 4),
  );
}
