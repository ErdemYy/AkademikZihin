export interface DashboardSummaryInput {
  readonly activeCourses: number;
  readonly openAssignments: number;
  readonly todaySchedules: number;
  readonly upcomingExams: number;
}
export function createDashboardSummary(input: DashboardSummaryInput) {
  return { ...input, totalAttentionItems: input.openAssignments + input.upcomingExams };
}
