import { localDateTimeToUtc } from "@/lib/date-time";

export interface PlanningSource {
  readonly assignmentId?: string;
  readonly courseId?: string;
  readonly courseDifficulty: number;
  readonly deadline: string;
  readonly estimatedMinutes: number;
  readonly examId?: string;
  readonly gradeImpact: number;
  readonly preparationLevel: number;
  readonly progressPercent: number;
  readonly rescheduleCount: number;
  readonly title: string;
}

export interface PlanningPreferences {
  readonly dailyMaxMinutes: number;
  readonly earliestStartTime: string;
  readonly latestEndTime: string;
  readonly minimumGapMinutes: number;
  readonly preferredBlockMinutes: number;
  readonly preferredDays: readonly number[];
  readonly shortBreakMinutes: number;
}

export interface PlanningBusyBlock {
  readonly end: string;
  readonly source: "calendar" | "course" | "existing";
  readonly start: string;
}

export interface PlanningInput {
  readonly busy: readonly PlanningBusyBlock[];
  readonly now: string;
  readonly periodEnd: string;
  readonly periodStart: string;
  readonly preferences: PlanningPreferences;
  readonly sources: readonly PlanningSource[];
  readonly timezone: string;
}

export interface PlanDraftTask {
  readonly assignmentId?: string;
  readonly blockIndex: number;
  readonly courseId?: string;
  readonly examId?: string;
  readonly priorityScore: number;
  readonly scheduledEnd: string;
  readonly scheduledStart: string;
  readonly title: string;
}

export interface PlanDraft {
  readonly explanation: string;
  readonly tasks: readonly PlanDraftTask[];
}

export interface StudyPlanAiProvider {
  propose(input: PlanningInput): Promise<PlanDraft>;
}

const clamp = (value: number): number => Math.max(0, Math.min(100, value));

export const calculatePriorityScore = (source: PlanningSource, now: Date): number => {
  const days = Math.max(0, (new Date(source.deadline).getTime() - now.getTime()) / 86_400_000);
  const urgency = clamp(100 - days * 10);
  const gradeImpact = clamp(source.gradeImpact);
  const difficulty = clamp((source.courseDifficulty / 5) * 100);
  const deficiency = clamp(
    Math.max(100 - source.progressPercent, ((5 - source.preparationLevel) / 5) * 100),
  );
  const duration = clamp((source.estimatedMinutes / 240) * 100);
  const postponement = clamp(source.rescheduleCount * 20);
  return Number(
    (
      urgency * 0.35 +
      gradeImpact * 0.2 +
      difficulty * 0.15 +
      deficiency * 0.15 +
      duration * 0.1 +
      postponement * 0.05
    ).toFixed(3),
  );
};

const datesBetween = (start: string, end: string): string[] => {
  const result: string[] = [];
  const cursor = new Date(`${start}T12:00:00Z`);
  const last = new Date(`${end}T12:00:00Z`);
  while (cursor <= last) {
    result.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return result;
};

const overlaps = (start: Date, end: Date, busy: readonly PlanningBusyBlock[]): boolean =>
  busy.some((block) => new Date(block.start) < end && new Date(block.end) > start);

const splitDuration = (total: number, preferred: number): number[] => {
  const blocks: number[] = [];
  let remaining = Math.max(15, total);
  while (remaining > 0) {
    if (remaining <= preferred) {
      blocks.push(remaining);
      break;
    }
    const next = remaining - preferred < 15 ? remaining : preferred;
    blocks.push(next);
    remaining -= next;
  }
  return blocks;
};

export const validatePlanDraft = (
  input: PlanningInput,
  draft: PlanDraft,
): { errors: string[]; valid: boolean } => {
  const errors: string[] = [];
  if (input.sources.length > 0 && draft.tasks.length === 0) errors.push("MISSING_SOURCES");
  const now = new Date(input.now);
  const sourceIds = new Set(
    input.sources.flatMap((source) => [source.assignmentId, source.examId].filter(Boolean)),
  );
  const daily = new Map<string, number>();
  const sorted = [...draft.tasks].sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart));
  for (const [index, task] of sorted.entries()) {
    const start = new Date(task.scheduledStart);
    const end = new Date(task.scheduledEnd);
    const sourceId = task.assignmentId ?? task.examId;
    if (!sourceId || !sourceIds.has(sourceId)) errors.push("UNKNOWN_SOURCE");
    if (!(start < end) || start < now) errors.push("INVALID_OR_PAST_INTERVAL");
    if (overlaps(start, end, input.busy)) errors.push("BUSY_CONFLICT");
    const previous = sorted[index - 1];
    if (previous && new Date(previous.scheduledEnd) > start) errors.push("TASK_OVERLAP");
    const minutes = Math.round((end.getTime() - start.getTime()) / 60_000);
    const day = new Intl.DateTimeFormat("en-CA", {
      day: "2-digit",
      month: "2-digit",
      timeZone: input.timezone,
      year: "numeric",
    }).format(start);
    daily.set(day, (daily.get(day) ?? 0) + minutes);
  }
  if ([...daily.values()].some((minutes) => minutes > input.preferences.dailyMaxMinutes))
    errors.push("DAILY_LIMIT_EXCEEDED");
  return { errors: [...new Set(errors)], valid: errors.length === 0 };
};

export const buildDeterministicPlan = (input: PlanningInput): PlanDraft => {
  const now = new Date(input.now);
  const preferredDates = datesBetween(input.periodStart, input.periodEnd).filter((date) =>
    input.preferences.preferredDays.includes(new Date(`${date}T12:00:00Z`).getUTCDay()),
  );
  const busy: PlanningBusyBlock[] = [...input.busy];
  const dailyMinutes = new Map<string, number>();
  const tasks: PlanDraftTask[] = [];
  const sources = [...input.sources].sort(
    (a, b) => calculatePriorityScore(b, now) - calculatePriorityScore(a, now),
  );

  for (const source of sources) {
    const score = calculatePriorityScore(source, now);
    const remaining = Math.max(
      15,
      Math.ceil((source.estimatedMinutes * (100 - source.progressPercent)) / 100),
    );
    const blocks = splitDuration(remaining, input.preferences.preferredBlockMinutes);
    for (const [blockIndex, duration] of blocks.entries()) {
      let placed = false;
      for (const date of preferredDates) {
        if ((dailyMinutes.get(date) ?? 0) + duration > input.preferences.dailyMaxMinutes) continue;
        const windowStart = new Date(
          localDateTimeToUtc(
            `${date}T${input.preferences.earliestStartTime.slice(0, 5)}`,
            input.timezone,
          ),
        );
        const windowEnd = new Date(
          localDateTimeToUtc(
            `${date}T${input.preferences.latestEndTime.slice(0, 5)}`,
            input.timezone,
          ),
        );
        const initial = Math.max(windowStart.getTime(), now.getTime() + 60_000);
        const aligned = Math.ceil(initial / (15 * 60_000)) * 15 * 60_000;
        for (
          let cursor = new Date(aligned);
          cursor.getTime() + duration * 60_000 <= windowEnd.getTime();
          cursor = new Date(cursor.getTime() + 15 * 60_000)
        ) {
          const end = new Date(cursor.getTime() + duration * 60_000);
          if (end > new Date(source.deadline) || overlaps(cursor, end, busy)) continue;
          tasks.push({
            ...(source.assignmentId ? { assignmentId: source.assignmentId } : {}),
            blockIndex,
            ...(source.courseId ? { courseId: source.courseId } : {}),
            ...(source.examId ? { examId: source.examId } : {}),
            priorityScore: score,
            scheduledEnd: end.toISOString(),
            scheduledStart: cursor.toISOString(),
            title: source.title,
          });
          const gap = Math.max(
            input.preferences.minimumGapMinutes,
            input.preferences.shortBreakMinutes,
          );
          busy.push({
            end: new Date(end.getTime() + gap * 60_000).toISOString(),
            source: "existing",
            start: cursor.toISOString(),
          });
          dailyMinutes.set(date, (dailyMinutes.get(date) ?? 0) + duration);
          placed = true;
          break;
        }
        if (placed) break;
      }
    }
  }
  return {
    explanation: `${tasks.length} çalışma bloğu; aciliyet, not etkisi, ders zorluğu, eksiklik, süre ve ertelenme ağırlıklarıyla deterministik olarak yerleştirildi.`,
    tasks,
  };
};

export const choosePlanDraft = async (
  input: PlanningInput,
  provider?: StudyPlanAiProvider,
  timeoutMs = 2_000,
): Promise<{ draft: PlanDraft; generatedBy: "ai" | "deterministic" | "fallback" }> => {
  const deterministic = buildDeterministicPlan(input);
  if (!provider) return { draft: deterministic, generatedBy: "deterministic" };
  try {
    const proposed = await Promise.race([
      provider.propose(input),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("PLANNING_AI_TIMEOUT")), timeoutMs),
      ),
    ]);
    return validatePlanDraft(input, proposed).valid
      ? { draft: proposed, generatedBy: "ai" }
      : { draft: deterministic, generatedBy: "fallback" };
  } catch {
    return { draft: deterministic, generatedBy: "fallback" };
  }
};
