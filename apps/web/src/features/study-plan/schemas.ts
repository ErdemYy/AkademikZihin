import { z } from "zod";

export const studyPreferencesSchema = z
  .object({
    auto_reschedule_enabled: z.boolean(),
    daily_max_minutes: z.coerce.number().int().min(30).max(720),
    earliest_start_time: z.string().regex(/^\d{2}:\d{2}$/),
    latest_end_time: z.string().regex(/^\d{2}:\d{2}$/),
    long_break_minutes: z.coerce.number().int().min(0).max(120),
    minimum_gap_minutes: z.coerce.number().int().min(0).max(120),
    preferred_block_minutes: z.coerce.number().int().min(15).max(180),
    preferred_days: z.array(z.coerce.number().int().min(0).max(6)).min(1),
    short_break_minutes: z.coerce.number().int().min(0).max(60),
  })
  .refine((value) => value.earliest_start_time < value.latest_end_time, {
    message: "Bitiş saati başlangıçtan sonra olmalıdır.",
    path: ["latest_end_time"],
  });

export const planPeriodSchema = z
  .object({
    period_end: z.iso.date(),
    period_start: z.iso.date(),
  })
  .refine((value) => value.period_end >= value.period_start, {
    message: "Bitiş tarihi başlangıçtan önce olamaz.",
    path: ["period_end"],
  })
  .refine(
    (value) =>
      new Date(`${value.period_end}T12:00:00Z`).getTime() -
        new Date(`${value.period_start}T12:00:00Z`).getTime() <=
      13 * 86_400_000,
    { message: "Plan dönemi en fazla 14 gün olabilir.", path: ["period_end"] },
  );

export const moveStudyTaskSchema = z.object({
  scheduled_end: z.iso.datetime({ local: true }),
  scheduled_start: z.iso.datetime({ local: true }),
  task_id: z.uuid(),
});
