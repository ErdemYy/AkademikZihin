import { z } from "zod";

const optionalInteger = z
  .union([z.literal(""), z.coerce.number().int().min(0).max(100000)])
  .transform((value) => (value === "" ? null : value));

export const assignmentSchema = z.object({
  course_id: z
    .string()
    .transform((value) => value || null)
    .pipe(z.string().uuid().nullable()),
  description: z
    .string()
    .trim()
    .max(10000)
    .transform((value) => value || null),
  due_at: z.string().transform((value) => value || null),
  estimated_minutes: optionalInteger,
  priority: z.enum(["low", "medium", "high", "urgent"]),
  progress_percent: z.coerce.number().int().min(0).max(100),
  status: z.enum(["pending", "planned", "in_progress", "completed", "overdue", "cancelled"]),
  submission_url: z
    .union([z.literal(""), z.string().url("Geçerli bir bağlantı girin.").max(2048)])
    .transform((value) => value || null),
  title: z.string().trim().min(1, "Ödev başlığı zorunludur.").max(300),
});

export const assignmentIdSchema = z.string().uuid("Geçersiz ödev kimliği.");
export const assignmentStatusSchema = z.enum([
  "pending",
  "planned",
  "in_progress",
  "completed",
  "overdue",
  "cancelled",
]);
