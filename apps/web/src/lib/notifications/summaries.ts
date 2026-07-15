import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

const localDateParts = (value: Date, timezone: string) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    timeZone: timezone,
    weekday: "short",
    year: "numeric",
  }).formatToParts(value);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return {
    date: `${part("year")}-${part("month")}-${part("day")}`,
    dayOfWeek: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(part("weekday")),
  };
};

const insertSummary = async (input: {
  body: string;
  idempotencyKey: string;
  title: string;
  type: "daily_summary" | "evening_review";
  userId: string;
}) => {
  const { data, error } = await createAdminClient()
    .from("notifications")
    .upsert(
      {
        body: input.body,
        idempotency_key: input.idempotencyKey,
        notification_type: input.type,
        scheduled_at: new Date().toISOString(),
        title: input.title,
        user_id: input.userId,
      },
      { ignoreDuplicates: true, onConflict: "user_id,idempotency_key" },
    )
    .select("id")
    .maybeSingle();
  if (error) throw error;
  return { created: Boolean(data), notificationId: data?.id ?? null };
};

export const createDailySummary = async (userId: string, now = new Date()) => {
  const admin = createAdminClient();
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("timezone")
    .eq("id", userId)
    .single();
  if (profileError) throw profileError;
  const local = localDateParts(now, profile.timezone);
  const horizon = new Date(now.getTime() + 7 * 86_400_000).toISOString();
  const examHorizon = new Date(now.getTime() + 14 * 86_400_000).toISOString();
  const dayEnd = new Date(now.getTime() + 24 * 60 * 60_000).toISOString();
  const [schedules, assignments, exams, studyTasks] = await Promise.all([
    admin
      .from("course_schedules")
      .select("id")
      .eq("user_id", userId)
      .eq("day_of_week", local.dayOfWeek)
      .lte("start_date", local.date)
      .or(`end_date.is.null,end_date.gte.${local.date}`),
    admin
      .from("assignments")
      .select("id")
      .eq("user_id", userId)
      .not("status", "in", '("completed","cancelled")')
      .gte("due_at", now.toISOString())
      .lte("due_at", horizon),
    admin
      .from("exams")
      .select("id")
      .eq("user_id", userId)
      .gte("exam_at", now.toISOString())
      .lte("exam_at", examHorizon),
    admin
      .from("study_tasks")
      .select("id")
      .eq("user_id", userId)
      .in("status", ["planned", "in_progress"])
      .gte("scheduled_start", now.toISOString())
      .lt("scheduled_start", dayEnd),
  ]);
  for (const result of [schedules, assignments, exams, studyTasks])
    if (result.error) throw result.error;
  return insertSummary({
    body: `Bugün ${schedules.data?.length ?? 0} dersiniz ve ${studyTasks.data?.length ?? 0} çalışma bloğunuz; önümüzdeki 7 günde ${assignments.data?.length ?? 0} açık ödeviniz, önümüzdeki 14 günde ${exams.data?.length ?? 0} sınavınız var.`,
    idempotencyKey: `daily-summary:${local.date}`,
    title: "Günlük Akademik Özet",
    type: "daily_summary",
    userId,
  });
};

export const createEveningReview = async (userId: string, now = new Date()) => {
  const admin = createAdminClient();
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("timezone")
    .eq("id", userId)
    .single();
  if (profileError) throw profileError;
  const local = localDateParts(now, profile.timezone);
  const since = new Date(now.getTime() - 24 * 60 * 60_000).toISOString();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60_000).toISOString();
  const [completed, deferred, critical, studyCompleted, studyDeferred, tomorrowTasks] =
    await Promise.all([
      admin
        .from("assignments")
        .select("id")
        .eq("user_id", userId)
        .eq("status", "completed")
        .gte("completed_at", since),
      admin
        .from("assignments")
        .select("id")
        .eq("user_id", userId)
        .in("status", ["overdue", "in_progress"]),
      admin
        .from("assignments")
        .select("id")
        .eq("user_id", userId)
        .not("status", "in", '("completed","cancelled")')
        .gte("due_at", now.toISOString())
        .lte("due_at", tomorrow),
      admin
        .from("study_tasks")
        .select("estimated_minutes")
        .eq("user_id", userId)
        .eq("status", "completed")
        .gte("completed_at", since),
      admin
        .from("study_tasks")
        .select("id")
        .eq("user_id", userId)
        .in("status", ["missed", "reschedule_requested"]),
      admin
        .from("study_tasks")
        .select("id")
        .eq("user_id", userId)
        .in("status", ["planned", "in_progress"])
        .gte("scheduled_start", now.toISOString())
        .lte("scheduled_start", tomorrow),
    ]);
  for (const result of [
    completed,
    deferred,
    critical,
    studyCompleted,
    studyDeferred,
    tomorrowTasks,
  ])
    if (result.error) throw result.error;
  const studyMinutes =
    studyCompleted.data?.reduce((sum, task) => sum + task.estimated_minutes, 0) ?? 0;
  return insertSummary({
    body: `Son 24 saatte ${completed.data?.length ?? 0} ödev ve ${studyCompleted.data?.length ?? 0} çalışma bloğu tamamlandı (${studyMinutes} dakika). ${deferred.data?.length ?? 0} ödev ile ${studyDeferred.data?.length ?? 0} blok ertelendi; yarın ${critical.data?.length ?? 0} kritik teslim ve ${tomorrowTasks.data?.length ?? 0} planlı blok var.`,
    idempotencyKey: `evening-review:${local.date}`,
    title: "Akşam Değerlendirmesi",
    type: "evening_review",
    userId,
  });
};
