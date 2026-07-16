export type AnalyticsMetric = {
  value: number;
  unit: "minutes" | "count" | "percent" | "score" | "ratio";
  metadata?: Record<string, unknown>;
};

export type AnalyticsSnapshot = {
  range: "today" | "this_week" | "last_4_weeks" | "this_term";
  periodStart: string;
  periodEnd: string;
  timezone: string;
  utcStart: string;
  utcEnd: string;
  metrics: Record<string, AnalyticsMetric>;
  courseMetrics: Array<{
    courseId: string;
    metricKey: string;
    value: number;
    unit: string;
  }>;
  comparison: Record<
    string,
    { current: number; previous: number; direction: "increase" | "decrease" | "stable" }
  >;
};

export const metricLabels: Record<string, string> = {
  actual_study_minutes: "Gerçekleşen çalışma",
  planned_study_minutes: "Planlanan çalışma",
  focus_session_count: "Odak oturumu",
  average_focus_score: "Ortalama odak puanı",
  interruption_count: "Kesinti",
  completed_assignments: "Tamamlanan ödev",
  overdue_assignments: "Geciken ödev",
  rescheduled_study_tasks: "Yeniden planlanan görev",
  assignment_completion_rate: "Ödev tamamlama",
  quiz_attempt_count: "Quiz denemesi",
  quiz_accuracy: "Quiz doğruluğu",
  flashcards_reviewed: "Tekrar edilen kart",
  flashcard_retention_rate: "Kart kalıcılığı",
  attendance_risk_count: "Devamsızlık riski",
  attendance_absence_count: "Devamsızlık",
  study_plan_adherence: "Plana uyum",
  graded_component_average: "Notlandırılan çalışma ortalaması",
  course_study_minutes: "Ders çalışma süresi",
  planned_course_study_minutes: "Planlanan ders süresi",
  goal_achievement_rate: "Hedef ilerlemesi",
  actual_study_minutes_change: "Çalışma süresi değişimi",
};

export const formatMetric = (value: number, unit: string) => {
  if (unit === "minutes") return `${value} dk`;
  if (unit === "percent") return `%${value}`;
  if (unit === "score") return `${value}/5`;
  return String(value);
};
