import { z } from "zod";

export const scheduleSchema = z
  .object({
    course_id: z.string().uuid("Bir ders seçin."),
    day_of_week: z.coerce.number().int().min(0).max(6),
    end_date: z
      .string()
      .trim()
      .transform((value) => value || null),
    end_time: z.string().regex(/^\d{2}:\d{2}$/, "Bitiş saatini seçin."),
    location: z
      .string()
      .trim()
      .max(200)
      .transform((value) => value || null),
    schedule_type: z.enum(["lecture", "laboratory", "tutorial", "online", "other"]),
    start_date: z.string().date("Başlangıç tarihini seçin."),
    start_time: z.string().regex(/^\d{2}:\d{2}$/, "Başlangıç saatini seçin."),
  })
  .superRefine((value, context) => {
    if (value.start_time >= value.end_time)
      context.addIssue({
        code: "custom",
        message: "Bitiş saati başlangıçtan sonra olmalıdır.",
        path: ["end_time"],
      });
    if (value.end_date && value.end_date < value.start_date)
      context.addIssue({
        code: "custom",
        message: "Bitiş tarihi başlangıçtan önce olamaz.",
        path: ["end_date"],
      });
  });

export const scheduleIdSchema = z.string().uuid("Geçersiz program kaydı.");
