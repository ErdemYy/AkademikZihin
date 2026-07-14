import { describe, expect, it } from "vitest";

import { parseAssignmentFilters } from "./filters";
import { assignmentSchema } from "./schemas";
import { canTransitionAssignment } from "./transitions";

const valid = {
  course_id: "",
  description: "",
  due_at: "2026-07-15T10:00",
  estimated_minutes: "60",
  priority: "high",
  progress_percent: "25",
  status: "in_progress",
  submission_url: "",
  title: "Rapor",
};
describe("assignmentSchema", () => {
  it("geçerli formu normalize eder", () =>
    expect(assignmentSchema.parse(valid)).toMatchObject({
      course_id: null,
      estimated_minutes: 60,
      title: "Rapor",
    }));
  it("boş başlığı reddeder", () =>
    expect(assignmentSchema.safeParse({ ...valid, title: " " }).success).toBe(false));
});
describe("assignment transitions", () => {
  it("önerilen geçişleri kabul eder", () =>
    expect(canTransitionAssignment("pending", "in_progress")).toBe(true));
  it("geçersiz atlamayı reddeder", () =>
    expect(canTransitionAssignment("pending", "completed")).toBe(false));
  it("tamamlanan görevin yeniden açılmasına izin verir", () =>
    expect(canTransitionAssignment("completed", "in_progress")).toBe(true));
});
describe("assignment filters", () => {
  it("izinli filtreleri korur", () =>
    expect(
      parseAssignmentFilters({
        overdue: "true",
        priority: "urgent",
        sort: "created",
        status: "pending",
      }),
    ).toMatchObject({ overdue: true, priority: "urgent", sort: "created", status: "pending" }));
  it("bilinmeyen filtreleri yok sayar", () =>
    expect(
      parseAssignmentFilters({ priority: "hack", sort: "hack", status: "hack" }),
    ).toMatchObject({ priority: undefined, sort: "due", status: undefined }));
  it("geçersiz ders kimliğini yok sayar", () =>
    expect(parseAssignmentFilters({ course: "not-a-uuid" }).course).toBeUndefined());
});
