import "server-only";

import { createHash } from "node:crypto";

import { localDateTimeToUtc } from "@/lib/date-time";
import { createAdminClient } from "@/lib/supabase/admin";

import type { StudyPlanAiProvider } from "./algorithm";
import { choosePlanDraft, type PlanningBusyBlock, type PlanningInput } from "./algorithm";

const sha256 = (value: unknown): string =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

const datesBetween = (start: string, end: string): string[] => {
  const dates: string[] = [];
  const cursor = new Date(`${start}T12:00:00Z`);
  const last = new Date(`${end}T12:00:00Z`);
  while (cursor <= last) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
};

export const generateStudyPlanRequest = async (
  requestId: string,
  workerId: string,
  options: { aiProvider?: StudyPlanAiProvider; now?: Date } = {},
): Promise<{ generatedBy: string; planId: string; taskCount: number }> => {
  const admin = createAdminClient();
  const { data: request, error: claimError } = await admin.rpc("claim_study_plan_generation", {
    p_request_id: requestId,
    p_worker_id: workerId,
  });
  if (claimError || !request) throw new Error("STUDY_PLAN_REQUEST_NOT_CLAIMABLE");
  try {
    const now = options.now ?? new Date();
    const [
      profileResult,
      preferencesResult,
      assignmentsResult,
      examsResult,
      schedulesResult,
      busyResult,
      previousResult,
    ] = await Promise.all([
      admin.from("profiles").select("timezone").eq("id", request.user_id).single(),
      admin.from("study_preferences").select("*").eq("user_id", request.user_id).single(),
      admin
        .from("assignments")
        .select(
          "id,user_id,course_id,title,due_at,priority,estimated_minutes,progress_percent,courses(difficulty_level)",
        )
        .eq("user_id", request.user_id)
        .not("status", "in", '("completed","cancelled")')
        .not("due_at", "is", null),
      admin
        .from("exams")
        .select(
          "id,user_id,course_id,title,exam_at,weight_percent,preparation_level,courses(difficulty_level)",
        )
        .eq("user_id", request.user_id)
        .gte("exam_at", now.toISOString()),
      admin
        .from("course_schedules")
        .select("day_of_week,start_time,end_time,start_date,end_date")
        .eq("user_id", request.user_id),
      admin
        .from("calendar_busy_blocks")
        .select("starts_at,ends_at")
        .eq("user_id", request.user_id)
        .gt("cache_expires_at", now.toISOString())
        .lt("starts_at", `${request.period_end}T23:59:59Z`)
        .gt("ends_at", `${request.period_start}T00:00:00Z`),
      admin
        .from("study_tasks")
        .select("assignment_id,exam_id,reschedule_count")
        .eq("user_id", request.user_id)
        .in("status", ["missed", "reschedule_requested"]),
    ]);
    const results = [
      profileResult,
      preferencesResult,
      assignmentsResult,
      examsResult,
      schedulesResult,
      busyResult,
      previousResult,
    ];
    const firstError = results.find((result) => result.error)?.error;
    if (firstError || !profileResult.data || !preferencesResult.data)
      throw firstError ?? new Error("STUDY_PLANNING_INPUT_MISSING");
    const timezone = profileResult.data.timezone;
    const dates = datesBetween(request.period_start, request.period_end);
    const busy: PlanningBusyBlock[] = (busyResult.data ?? []).map((block) => ({
      end: block.ends_at,
      source: "calendar",
      start: block.starts_at,
    }));
    for (const schedule of schedulesResult.data ?? []) {
      for (const date of dates) {
        if (new Date(`${date}T12:00:00Z`).getUTCDay() !== schedule.day_of_week) continue;
        if (date < schedule.start_date || (schedule.end_date && date > schedule.end_date)) continue;
        busy.push({
          end: localDateTimeToUtc(`${date}T${schedule.end_time.slice(0, 5)}`, timezone),
          source: "course",
          start: localDateTimeToUtc(`${date}T${schedule.start_time.slice(0, 5)}`, timezone),
        });
      }
    }
    const reschedules = new Map<string, number>();
    for (const task of previousResult.data ?? []) {
      const id = task.assignment_id ?? task.exam_id;
      if (id) reschedules.set(id, Math.max(reschedules.get(id) ?? 0, task.reschedule_count));
    }
    const priorityImpact: Record<string, number> = { high: 80, low: 30, medium: 55, urgent: 100 };
    const sources = [
      ...(assignmentsResult.data ?? []).map((assignment) => ({
        assignmentId: assignment.id,
        courseDifficulty: assignment.courses?.difficulty_level ?? 3,
        ...(assignment.course_id ? { courseId: assignment.course_id } : {}),
        deadline: assignment.due_at!,
        estimatedMinutes: assignment.estimated_minutes ?? 60,
        gradeImpact: priorityImpact[assignment.priority] ?? 50,
        preparationLevel: 5,
        progressPercent: assignment.progress_percent,
        rescheduleCount: reschedules.get(assignment.id) ?? 0,
        title: assignment.title,
      })),
      ...(examsResult.data ?? []).map((exam) => ({
        courseDifficulty: exam.courses?.difficulty_level ?? 3,
        courseId: exam.course_id,
        deadline: exam.exam_at,
        estimatedMinutes: Math.max(60, (5 - exam.preparation_level) * 60),
        examId: exam.id,
        gradeImpact: exam.weight_percent ?? 50,
        preparationLevel: exam.preparation_level,
        progressPercent: exam.preparation_level * 20,
        rescheduleCount: reschedules.get(exam.id) ?? 0,
        title: `${exam.title} sınav hazırlığı`,
      })),
    ];
    const preferences = preferencesResult.data;
    const input: PlanningInput = {
      busy,
      now: now.toISOString(),
      periodEnd: request.period_end,
      periodStart: request.period_start,
      preferences: {
        dailyMaxMinutes: preferences.daily_max_minutes,
        earliestStartTime: preferences.earliest_start_time,
        latestEndTime: preferences.latest_end_time,
        minimumGapMinutes: preferences.minimum_gap_minutes,
        preferredBlockMinutes: preferences.preferred_block_minutes,
        preferredDays: preferences.preferred_days,
        shortBreakMinutes: preferences.short_break_minutes,
      },
      sources,
      timezone,
    };
    const selected = await choosePlanDraft(input, options.aiProvider);
    const { data: planId, error: persistError } = await admin.rpc("persist_study_plan_draft", {
      p_explanation: selected.draft.explanation,
      p_generated_by: selected.generatedBy,
      p_input_hash: sha256(input),
      p_request_id: request.id,
      p_tasks: selected.draft.tasks.map((task) => ({ ...task })),
      p_worker_id: workerId,
    });
    if (persistError) throw persistError;
    return { generatedBy: selected.generatedBy, planId, taskCount: selected.draft.tasks.length };
  } catch (error) {
    await admin
      .from("study_plan_generation_requests")
      .update({
        claimed_at: null,
        claimed_by: null,
        error_code: "STUDY_PLAN_GENERATION_FAILED",
        status: "failed",
      })
      .eq("id", request.id)
      .eq("claimed_by", workerId);
    throw error;
  }
};
