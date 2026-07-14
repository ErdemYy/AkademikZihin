import { z } from "zod";

const optionalDecimal = z
  .union([z.literal(""), z.coerce.number().min(0).max(999)])
  .transform((value) => (value === "" ? null : value));

export const courseSchema = z.object({
  code: z
    .string()
    .trim()
    .max(40, "Kod en fazla 40 karakter olabilir.")
    .transform((value) => value || null),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Geçerli bir renk seçin."),
  credit: optionalDecimal,
  difficulty_level: z.coerce.number().int().min(1).max(5),
  ects: optionalDecimal,
  instructor: z
    .string()
    .trim()
    .max(200)
    .transform((value) => value || null),
  name: z.string().trim().min(1, "Ders adı zorunludur.").max(200),
});

export const courseIdSchema = z.string().uuid("Geçersiz ders kimliği.");
