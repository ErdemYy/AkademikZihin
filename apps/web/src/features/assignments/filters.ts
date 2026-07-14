import { ASSIGNMENT_STATUS_LABELS, PRIORITY_LABELS } from "@/lib/labels";

export function parseAssignmentFilters(input: {
  course?: string;
  overdue?: string;
  priority?: string;
  sort?: string;
  status?: string;
}) {
  const course =
    input.course &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.course)
      ? input.course
      : undefined;
  const sort: "created" | "due" | "priority" =
    input.sort === "created" || input.sort === "priority" ? input.sort : "due";
  return {
    course,
    overdue: input.overdue === "true",
    priority: input.priority && input.priority in PRIORITY_LABELS ? input.priority : undefined,
    sort,
    status: input.status && input.status in ASSIGNMENT_STATUS_LABELS ? input.status : undefined,
  };
}
