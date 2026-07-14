import { APP_ENVIRONMENTS, DEFAULT_TIMEZONE } from "@akademikzihin/config";
import type { AppEnvironment } from "@akademikzihin/shared-types";
import { z } from "zod";

export class EnvironmentValidationError extends Error {
  public readonly fields: readonly string[];

  public constructor(scope: string, fields: readonly string[]) {
    const fieldList = fields.length > 0 ? fields.join(", ") : "bilinmeyen alan";
    super(`${scope} ortam değişkenleri geçersiz. Kontrol edilmesi gereken alanlar: ${fieldList}.`);
    this.name = "EnvironmentValidationError";
    this.fields = fields;
  }
}

export const appEnvironmentSchema = z.enum(APP_ENVIRONMENTS);

export const appRuntimeEnvironmentSchema = z.object({
  APP_ENV: appEnvironmentSchema,
  APP_TIMEZONE: z.literal(DEFAULT_TIMEZONE),
  APP_URL: z.url(),
});

export const botRuntimeEnvironmentSchema = z.object({
  APP_ENV: appEnvironmentSchema,
  APP_TIMEZONE: z.literal(DEFAULT_TIMEZONE),
});

const supabaseKeySchema = z.string().trim().min(1).max(4096);

export const supabaseWebEnvironmentSchema = z.object({
  NEXT_PUBLIC_SUPABASE_ANON_KEY: supabaseKeySchema,
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
});

export const supabaseServerEnvironmentSchema = z.object({
  SUPABASE_ANON_KEY: supabaseKeySchema,
  SUPABASE_URL: z.url(),
});

export const supabaseAdminEnvironmentSchema = supabaseServerEnvironmentSchema.extend({
  SUPABASE_SERVICE_ROLE_KEY: supabaseKeySchema,
});

export const supabaseCliEnvironmentSchema = z.object({
  SUPABASE_ACCESS_TOKEN: supabaseKeySchema,
  SUPABASE_DB_PASSWORD: supabaseKeySchema,
  SUPABASE_PROJECT_REF: z.string().regex(/^[a-z]{20}$/),
});

export const supabaseTestEnvironmentSchema = supabaseWebEnvironmentSchema.extend({
  SUPABASE_ANON_KEY: supabaseKeySchema,
  SUPABASE_URL: z.url(),
});

export type AppRuntimeEnvironment = z.infer<typeof appRuntimeEnvironmentSchema>;
export type BotRuntimeEnvironment = z.infer<typeof botRuntimeEnvironmentSchema>;
export type SupabaseCliEnvironment = z.infer<typeof supabaseCliEnvironmentSchema>;
export type SupabaseAdminEnvironment = z.infer<typeof supabaseAdminEnvironmentSchema>;
export type SupabaseServerEnvironment = z.infer<typeof supabaseServerEnvironmentSchema>;
export type SupabaseTestEnvironment = z.infer<typeof supabaseTestEnvironmentSchema>;
export type SupabaseWebEnvironment = z.infer<typeof supabaseWebEnvironmentSchema>;

export const validateEnvironment = <TOutput>(
  schema: z.ZodType<TOutput>,
  input: unknown,
  scope: string,
): TOutput => {
  const result = schema.safeParse(input);

  if (!result.success) {
    const fields = [
      ...new Set(result.error.issues.map((issue) => issue.path.join(".") || "environment")),
    ];
    throw new EnvironmentValidationError(scope, fields);
  }

  return result.data;
};

export const loadAppEnvironment = (
  input: Record<string, string | undefined>,
): AppRuntimeEnvironment => validateEnvironment(appRuntimeEnvironmentSchema, input, "Web");

export const loadBotEnvironment = (
  input: Record<string, string | undefined>,
): BotRuntimeEnvironment => validateEnvironment(botRuntimeEnvironmentSchema, input, "Telegram bot");

export const loadSupabaseCliEnvironment = (
  input: Record<string, string | undefined>,
): SupabaseCliEnvironment =>
  validateEnvironment(supabaseCliEnvironmentSchema, input, "Supabase CLI");

export const loadSupabaseAdminEnvironment = (
  input: Record<string, string | undefined>,
): SupabaseAdminEnvironment =>
  validateEnvironment(supabaseAdminEnvironmentSchema, input, "Supabase yönetici sunucusu");

export const loadSupabaseServerEnvironment = (
  input: Record<string, string | undefined>,
): SupabaseServerEnvironment =>
  validateEnvironment(supabaseServerEnvironmentSchema, input, "Supabase sunucu");

export const loadSupabaseTestEnvironment = (
  input: Record<string, string | undefined>,
): SupabaseTestEnvironment =>
  validateEnvironment(supabaseTestEnvironmentSchema, input, "Supabase test");

export const loadSupabaseWebEnvironment = (
  input: Record<string, string | undefined>,
): SupabaseWebEnvironment =>
  validateEnvironment(supabaseWebEnvironmentSchema, input, "Supabase web");

export type { AppEnvironment };
