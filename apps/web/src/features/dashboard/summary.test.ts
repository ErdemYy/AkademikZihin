import { describe, expect, it } from "vitest";

import { createDashboardSummary } from "./summary";

describe("createDashboardSummary", () => {
  it("dikkat gerektiren toplamı hesaplar", () =>
    expect(
      createDashboardSummary({
        activeCourses: 4,
        openAssignments: 3,
        todaySchedules: 2,
        upcomingExams: 1,
      }).totalAttentionItems,
    ).toBe(4));
});
