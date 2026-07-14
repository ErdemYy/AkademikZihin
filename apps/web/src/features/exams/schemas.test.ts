import { describe, expect, it } from "vitest";

import { examSchema } from "./schemas";

describe("examSchema", () => {
  it("geçerli sınavı kabul eder", () =>
    expect(
      examSchema.safeParse({
        course_id: crypto.randomUUID(),
        exam_at: "2026-08-01T09:00",
        exam_type: "final",
        location: "A1",
        preparation_level: "3",
        target_grade: "80",
        title: "Final",
        weight_percent: "50",
      }).success,
    ).toBe(true));
  it("100 üzeri hedef notu reddeder", () =>
    expect(
      examSchema.safeParse({
        course_id: crypto.randomUUID(),
        exam_at: "2026-08-01T09:00",
        exam_type: "final",
        location: "",
        preparation_level: "3",
        target_grade: "101",
        title: "Final",
        weight_percent: "50",
      }).success,
    ).toBe(false));
});
