import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export const getStudyPlanPage = async () => {
  const user = await requireAuthenticatedUser();
  const supabase = await createClient();
  const { data: plan, error: planError } = await supabase
    .from("study_plans")
    .select("*")
    .eq("user_id", user.id)
    .in("status", ["awaiting_approval", "active", "approved", "draft"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (planError) throw planError;
  const { data: tasks, error: taskError } = plan
    ? await supabase
        .from("study_tasks")
        .select("*,courses(name)")
        .eq("study_plan_id", plan.id)
        .order("scheduled_start")
    : { data: [], error: null };
  if (taskError) throw taskError;
  return { plan, tasks: tasks ?? [] };
};

export const getStudyPreferences = async () => {
  const user = await requireAuthenticatedUser();
  const { data, error } = await (
    await createClient()
  )
    .from("study_preferences")
    .select("*")
    .eq("user_id", user.id)
    .single();
  if (error) throw error;
  return data;
};
