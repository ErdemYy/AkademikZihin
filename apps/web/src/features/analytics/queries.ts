import { createClient } from "@/lib/supabase/server";

import type { AnalyticsSnapshot } from "./types";

export async function getAnalyticsPage(range: AnalyticsSnapshot["range"]) {
  const supabase = await createClient();
  const [{ data, error }, { data: courses, error: courseError }] = await Promise.all([
    supabase.rpc("analytics_snapshot", {
      p_range: range,
      p_reference: new Date().toISOString(),
    }),
    supabase.from("courses").select("id,name,code").order("name"),
  ]);
  if (error) throw error;
  if (courseError) throw courseError;
  return { courses: courses ?? [], snapshot: data as unknown as AnalyticsSnapshot };
}

export async function getWeeklyReports() {
  const { data, error } = await (
    await createClient()
  )
    .from("weekly_reports")
    .select("id,week_start,week_end,status,generated_at,narrative_provider")
    .order("week_start", { ascending: false });
  if (error) throw error;
  return data;
}

export async function getWeeklyReport(reportId: string) {
  const supabase = await createClient();
  const [{ data: report, error }, { data: metrics }, { data: courses }] = await Promise.all([
    supabase
      .from("weekly_reports")
      .select(
        "id,week_start,week_end,timezone,status,generated_at,narrative,narrative_provider,narrative_model",
      )
      .eq("id", reportId)
      .maybeSingle(),
    supabase
      .from("weekly_report_metrics")
      .select("id,metric_key,course_id,academic_goal_id,numeric_value,unit,metadata_json")
      .eq("weekly_report_id", reportId)
      .order("metric_key"),
    supabase.from("courses").select("id,name,code").order("name"),
  ]);
  if (error) throw error;
  return { report, metrics: metrics ?? [], courses: courses ?? [] };
}

export async function getGoalsPage() {
  const supabase = await createClient();
  const [{ data: goals, error }, { data: courses }] = await Promise.all([
    supabase
      .from("academic_goals")
      .select("id,course_id,goal_type,target_value,period_start,period_end,status")
      .order("period_start", { ascending: false }),
    supabase.from("courses").select("id,name,code").eq("is_active", true).order("name"),
  ]);
  if (error) throw error;
  return { goals: goals ?? [], courses: courses ?? [] };
}
