export type AssignmentStatus =
  "cancelled" | "completed" | "in_progress" | "overdue" | "pending" | "planned";

const TRANSITIONS: Readonly<Record<AssignmentStatus, readonly AssignmentStatus[]>> = {
  cancelled: ["pending"],
  completed: ["in_progress"],
  in_progress: ["completed", "cancelled"],
  overdue: ["in_progress", "completed", "cancelled"],
  pending: ["planned", "in_progress", "cancelled"],
  planned: ["in_progress", "cancelled"],
};

export function canTransitionAssignment(from: AssignmentStatus, to: AssignmentStatus) {
  return TRANSITIONS[from].includes(to);
}
export function assignmentTransitionOptions(status: AssignmentStatus) {
  return TRANSITIONS[status];
}
