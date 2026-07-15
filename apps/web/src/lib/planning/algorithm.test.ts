// @vitest-environment node

import { describe, expect, it, vi } from "vitest";

import {
  buildDeterministicPlan,
  calculatePriorityScore,
  choosePlanDraft,
  type PlanningInput,
  type PlanningSource,
  validatePlanDraft,
} from "./algorithm";

const source = (overrides: Partial<PlanningSource> = {}): PlanningSource => ({
  assignmentId: "10000000-0000-4000-8000-000000000001",
  courseDifficulty: 3,
  courseId: "20000000-0000-4000-8000-000000000001",
  deadline: "2026-07-24T18:00:00Z",
  estimatedMinutes: 120,
  gradeImpact: 70,
  preparationLevel: 5,
  progressPercent: 0,
  rescheduleCount: 0,
  title: "Algoritma ödevi",
  ...overrides,
});

const input = (overrides: Partial<PlanningInput> = {}): PlanningInput => ({
  busy: [],
  now: "2026-07-20T05:00:00Z",
  periodEnd: "2026-07-24",
  periodStart: "2026-07-20",
  preferences: {
    dailyMaxMinutes: 180,
    earliestStartTime: "09:00",
    latestEndTime: "18:00",
    minimumGapMinutes: 10,
    preferredBlockMinutes: 45,
    preferredDays: [1, 2, 3, 4, 5],
    shortBreakMinutes: 10,
  },
  sources: [source()],
  timezone: "Europe/Istanbul",
  ...overrides,
});

describe("deterministik çalışma planı", () => {
  it("%35/%20/%15/%15/%10/%5 ağırlıklı öncelik hesaplar", () => {
    const urgent = calculatePriorityScore(
      source({ courseDifficulty: 5, rescheduleCount: 3 }),
      new Date("2026-07-23T18:00:00Z"),
    );
    const relaxed = calculatePriorityScore(
      source({ courseDifficulty: 1, deadline: "2026-08-20T18:00:00Z" }),
      new Date("2026-07-20T05:00:00Z"),
    );
    expect(urgent).toBeGreaterThan(relaxed);
    expect(urgent).toBeLessThanOrEqual(100);
  });

  it("büyük görevi tercih edilen bloklara böler", () => {
    const draft = buildDeterministicPlan(input());
    expect(draft.tasks).toHaveLength(3);
    expect(
      draft.tasks.map(
        (task) =>
          (new Date(task.scheduledEnd).getTime() - new Date(task.scheduledStart).getTime()) /
          60_000,
      ),
    ).toEqual([45, 45, 30]);
  });

  it("günlük maksimum süreyi aşmadan blokları günlere dağıtır", () => {
    const value = input({ preferences: { ...input().preferences, dailyMaxMinutes: 60 } });
    const draft = buildDeterministicPlan(value);
    const totals = new Map<string, number>();
    for (const task of draft.tasks) {
      const day = task.scheduledStart.slice(0, 10);
      const minutes =
        (new Date(task.scheduledEnd).getTime() - new Date(task.scheduledStart).getTime()) / 60_000;
      totals.set(day, (totals.get(day) ?? 0) + minutes);
    }
    expect(Math.max(...totals.values())).toBeLessThanOrEqual(60);
  });

  it("Google busy ve ders bloklarıyla çakışmaz", () => {
    const value = input({
      busy: [
        { end: "2026-07-20T08:00:00Z", source: "calendar", start: "2026-07-20T06:00:00Z" },
        { end: "2026-07-20T10:00:00Z", source: "course", start: "2026-07-20T08:00:00Z" },
      ],
    });
    const draft = buildDeterministicPlan(value);
    expect(new Date(draft.tasks[0]!.scheduledStart).getTime()).toBeGreaterThanOrEqual(
      new Date("2026-07-20T10:00:00Z").getTime(),
    );
    expect(validatePlanDraft(value, draft)).toEqual({ errors: [], valid: true });
  });

  it("geçmiş ve çakışan AI bloklarını reddeder", () => {
    const value = input();
    const invalid = {
      explanation: "invalid",
      tasks: [
        {
          assignmentId: value.sources[0]!.assignmentId!,
          blockIndex: 0,
          courseId: value.sources[0]!.courseId!,
          priorityScore: 90,
          scheduledEnd: "2026-07-19T07:00:00Z",
          scheduledStart: "2026-07-19T06:00:00Z",
          title: "Geçmiş",
        },
      ],
    };
    expect(validatePlanDraft(value, invalid)).toMatchObject({ valid: false });
  });

  it("geçersiz AI çıktısında deterministik fallback kullanır", async () => {
    const result = await choosePlanDraft(input(), {
      propose: async () => ({ explanation: "invalid", tasks: [] }),
    });
    expect(result.generatedBy).toBe("fallback");
    expect(result.draft.tasks.length).toBeGreaterThan(0);
  });

  it("bilinmeyen kaynaklı AI çıktısında fallback kullanır", async () => {
    const result = await choosePlanDraft(input(), {
      propose: async () => ({
        explanation: "invalid",
        tasks: [
          {
            assignmentId: crypto.randomUUID(),
            blockIndex: 0,
            priorityScore: 50,
            scheduledEnd: "2026-07-20T08:00:00Z",
            scheduledStart: "2026-07-20T07:00:00Z",
            title: "Uydurma",
          },
        ],
      }),
    });
    expect(result.generatedBy).toBe("fallback");
    expect(result.draft.tasks.length).toBeGreaterThan(0);
  });

  it("AI timeout durumunda deterministik fallback kullanır", async () => {
    vi.useFakeTimers();
    const promise = choosePlanDraft(input(), { propose: () => new Promise(() => undefined) }, 100);
    await vi.advanceTimersByTimeAsync(101);
    await expect(promise).resolves.toMatchObject({ generatedBy: "fallback" });
    vi.useRealTimers();
  });
});
