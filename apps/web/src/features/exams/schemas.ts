import { z } from "zod";

const optionalGrade = z
  .union([z.literal(""), z.coerce.number().min(0).max(100)])
  .transform((value) => (value === "" ? null : value));

export const examSchema = z.object({
  course_id: z.string().uuid("Bir ders seçin."),
  exam_at: z.string().min(1, "Sınav tarihini seçin."),
  exam_type: z.enum([
    "quiz",
    "midterm",
    "final",
    "makeup",
    "laboratory",
    "presentation",
    "project_evaluation",
    "other",
  ]),
  location: z
    .string()
    .trim()
    .max(200)
    .transform((value) => value || null),
  preparation_level: z.coerce.number().int().min(0).max(5),
  target_grade: optionalGrade,
  title: z.string().trim().min(1, "Sınav başlığı zorunludur.").max(300),
  weight_percent: optionalGrade,
});

export const examIdSchema = z.string().uuid("Geçersiz sınav kimliği.");
