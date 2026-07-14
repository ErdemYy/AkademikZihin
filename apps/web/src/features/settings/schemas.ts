import { z } from "zod";

const optionalTime = z
  .string()
  .regex(/^(|\d{2}:\d{2})$/, "Geçerli bir saat seçin.")
  .transform((value) => value || null);

export const profileSchema = z.object({
  daily_summary_time: optionalTime,
  evening_summary_time: optionalTime,
  full_name: z.string().trim().min(1, "Ad soyad zorunludur.").max(100),
  locale: z.enum(["tr-TR", "en-US"]),
  timezone: z.enum(["Europe/Istanbul", "UTC", "Europe/London", "Europe/Berlin"]),
  week_starts_on: z.coerce.number().int().min(0).max(6),
});

export const preferencesSchema = z.object({
  assignment_reminders_enabled: z.boolean(),
  daily_summary_enabled: z.boolean(),
  email_enabled: z.boolean(),
  evening_summary_enabled: z.boolean(),
  exam_reminders_enabled: z.boolean(),
  push_enabled: z.boolean(),
  quiet_hours_end: z.string().regex(/^\d{2}:\d{2}$/),
  quiet_hours_start: z.string().regex(/^\d{2}:\d{2}$/),
  telegram_enabled: z.boolean(),
});
