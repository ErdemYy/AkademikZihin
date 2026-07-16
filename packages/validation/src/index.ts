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

const secretValueSchema = z.string().trim().min(16).max(4096);

export const telegramBotEnvironmentSchema = botRuntimeEnvironmentSchema.extend({
  OPENAI_API_BASE_URL: z.url(),
  OPENAI_API_KEY: secretValueSchema,
  OPENAI_MODEL_TASK_PARSER: z.string().trim().min(1).max(100),
  SUPABASE_SERVICE_ROLE_KEY: secretValueSchema,
  SUPABASE_URL: z.url(),
  TELEGRAM_BOT_TOKEN: z.string().regex(/^\d{6,12}:[A-Za-z0-9_-]{20,}$/),
  TELEGRAM_WEBHOOK_PUBLIC_URL: z.url().refine((value) => value.startsWith("https://"), {
    message: "Telegram webhook URL HTTPS olmalÄ±dÄ±r.",
  }),
  TELEGRAM_WEBHOOK_SECRET: z.string().regex(/^[A-Za-z0-9_-]{16,256}$/),
});

export const telegramCommandSchema = z.enum([
  "start",
  "yardim",
  "bugun",
  "dersler",
  "odevler",
  "sinavlar",
  "plan",
  "baglanti",
  "iptal",
]);

const nullableTrimmedText = (maximum: number) => z.string().trim().min(1).max(maximum).nullable();

export const academicTaskDraftSchema = z
  .object({
    assignment: z
      .object({
        description: nullableTrimmedText(10_000),
        dueAt: z.iso.datetime({ offset: true }).nullable(),
        priority: z.enum(["low", "medium", "high", "urgent"]),
      })
      .strict()
      .nullable(),
    confidence: z.number().min(0).max(1),
    courseQuery: nullableTrimmedText(200),
    exam: z
      .object({
        examAt: z.iso.datetime({ offset: true }).nullable(),
        examType: z.enum([
          "quiz",
          "midterm",
          "final",
          "makeup",
          "laboratory",
          "presentation",
          "project_evaluation",
          "other",
        ]),
        location: nullableTrimmedText(200),
      })
      .strict()
      .nullable(),
    kind: z.enum(["assignment", "exam", "unknown"]),
    needsClarification: z.boolean(),
    reasoningCode: z.enum([
      "ok",
      "ambiguous_course",
      "ambiguous_datetime",
      "insufficient_information",
      "not_academic_task",
    ]),
    schemaVersion: z.literal("1"),
    title: nullableTrimmedText(300),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.kind === "assignment" && (!value.assignment || value.exam)) {
      context.addIssue({ code: "custom", message: "Ã–dev taslaÄŸÄ± tutarsÄ±z." });
    }
    if (value.kind === "exam" && (!value.exam || value.assignment)) {
      context.addIssue({ code: "custom", message: "SÄ±nav taslaÄŸÄ± tutarsÄ±z." });
    }
    if (value.kind === "unknown" && (value.assignment || value.exam)) {
      context.addIssue({ code: "custom", message: "Bilinmeyen taslak veri iÃ§eremez." });
    }
    if (!value.needsClarification && value.kind !== "unknown" && !value.title) {
      context.addIssue({ code: "custom", message: "Onaylanabilir taslak baÅŸlÄ±k iÃ§ermelidir." });
    }
  });

const supabaseKeySchema = z.string().trim().min(1).max(4096);

const positiveIntegerFromEnvironment = (minimum: number, maximum: number) =>
  z.coerce.number().int().min(minimum).max(maximum);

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

export const automationServerEnvironmentSchema = z.object({
  N8N_INTERNAL_BASE_URL: z.url().refine((value) => !value.endsWith("/"), {
    message: "Temel URL sonunda / olmamalıdır.",
  }),
  N8N_MAX_PAYLOAD_BYTES: positiveIntegerFromEnvironment(1024, 1_048_576),
  N8N_REQUEST_TIMEOUT_MS: positiveIntegerFromEnvironment(100, 60_000),
  N8N_WEBHOOK_JWT_AUDIENCE: z.string().trim().min(1).max(100),
  N8N_WEBHOOK_JWT_ISSUER: z.string().trim().min(1).max(100),
  N8N_WEBHOOK_JWT_SECRET: z.string().min(32).max(4096),
  N8N_WEBHOOK_JWT_TTL_SECONDS: positiveIntegerFromEnvironment(1, 120),
  N8N_WEBHOOK_PATH_PREFIX: z.string().regex(/^\/[A-Za-z0-9/_-]*[A-Za-z0-9_-]$/),
});

// Padding kullanılmayan 32-byte base64url değerinin uzunluğu tam olarak 43 karakterdir.
// Son karakterin kullanılmayan iki bitinin sıfır olması canonical encoding'i zorunlu kılar.
const googleEncryptionKeySchema = z.string().regex(/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/, {
  message: "Google token encryption key canonical 32-byte base64url olmalıdır.",
});

export const notificationEnvironmentSchema = z.object({
  EMAIL_API_BASE_URL: z.url(),
  EMAIL_FROM: z.email(),
  EMAIL_PROVIDER: z.enum(["mock", "resend"]),
  EMAIL_PROVIDER_API_KEY: secretValueSchema,
  FIREBASE_CLIENT_EMAIL: z.email(),
  FIREBASE_PRIVATE_KEY: secretValueSchema,
  FIREBASE_PROJECT_ID: z.string().trim().min(3).max(100),
  FIREBASE_TOKEN_URL: z.url(),
  FCM_API_BASE_URL: z.url(),
  FCM_PROVIDER: z.enum(["mock", "http_v1"]),
  NOTIFICATION_REQUEST_TIMEOUT_MS: positiveIntegerFromEnvironment(100, 60_000),
  NOTIFICATION_TOKEN_ENCRYPTION_KEY: googleEncryptionKeySchema,
  NOTIFICATION_TOKEN_ENCRYPTION_KEY_VERSION: positiveIntegerFromEnvironment(1, 2_147_483_647),
  N8N_NOTIFICATION_GATEWAY_JWT_AUDIENCE: z.string().trim().min(1).max(100),
  N8N_NOTIFICATION_GATEWAY_JWT_ISSUER: z.string().trim().min(1).max(100),
  N8N_NOTIFICATION_GATEWAY_JWT_SECRET: z.string().min(32).max(4096),
  N8N_NOTIFICATION_GATEWAY_JWT_TTL_SECONDS: positiveIntegerFromEnvironment(1, 120),
});

export const googleCalendarEnvironmentSchema = z.object({
  GOOGLE_CALENDAR_API_BASE_URL: z.url(),
  GOOGLE_CALENDAR_ASSIGNMENT_BLOCK_MINUTES: positiveIntegerFromEnvironment(5, 240),
  GOOGLE_CALENDAR_BUSY_CACHE_TTL_MINUTES: positiveIntegerFromEnvironment(1, 1440).default(15),
  GOOGLE_CALENDAR_BUSY_WINDOW_DAYS: positiveIntegerFromEnvironment(1, 90).default(14),
  GOOGLE_CALENDAR_AUTH_URL: z.url(),
  GOOGLE_CALENDAR_DEFAULT_EXAM_DURATION_MINUTES: positiveIntegerFromEnvironment(15, 720),
  GOOGLE_CALENDAR_NAME: z.string().trim().min(1).max(200),
  GOOGLE_CALENDAR_INBOUND_PAGE_SIZE: positiveIntegerFromEnvironment(1, 2500).default(250),
  GOOGLE_CALENDAR_POLL_INTERVAL_MINUTES: positiveIntegerFromEnvironment(1, 1440).default(5),
  GOOGLE_CALENDAR_REQUEST_TIMEOUT_MS: positiveIntegerFromEnvironment(100, 60_000),
  GOOGLE_CALENDAR_TIMEZONE: z.literal(DEFAULT_TIMEZONE),
  GOOGLE_CALENDAR_TOKEN_URL: z.url(),
  GOOGLE_CALENDAR_WATCH_RENEWAL_LEAD_MINUTES: positiveIntegerFromEnvironment(5, 10080).default(
    1440,
  ),
  GOOGLE_CALENDAR_WEBHOOK_URL: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    z
      .url()
      .refine((value) => value.startsWith("https://"), {
        message: "Google Calendar webhook URL HTTPS olmalıdır.",
      })
      .optional(),
  ),
  GOOGLE_CLIENT_ID: z.string().trim().min(10).max(512),
  GOOGLE_CLIENT_SECRET: secretValueSchema,
  GOOGLE_OAUTH_REDIRECT_URI: z.url(),
  GOOGLE_OAUTH_AVAILABILITY_SCOPES: z
    .string()
    .default(
      "https://www.googleapis.com/auth/calendar.freebusy https://www.googleapis.com/auth/calendar.calendarlist.readonly",
    )
    .transform((value) => [...new Set(value.trim().split(/\s+/u))].sort())
    .pipe(
      z
        .array(
          z.enum([
            "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
            "https://www.googleapis.com/auth/calendar.freebusy",
          ]),
        )
        .length(2),
    ),
  GOOGLE_OAUTH_SCOPES: z
    .string()
    .trim()
    .transform((value) => value.split(/\s+/u))
    .pipe(z.array(z.literal("https://www.googleapis.com/auth/calendar.app.created")).length(1)),
  GOOGLE_OAUTH_STATE_TTL_SECONDS: positiveIntegerFromEnvironment(60, 600),
  GOOGLE_TOKEN_ENCRYPTION_KEY: googleEncryptionKeySchema,
  GOOGLE_TOKEN_ENCRYPTION_KEY_VERSION: positiveIntegerFromEnvironment(1, 2_147_483_647),
  N8N_CALENDAR_GATEWAY_JWT_AUDIENCE: z.string().trim().min(1).max(100),
  N8N_CALENDAR_GATEWAY_JWT_ISSUER: z.string().trim().min(1).max(100),
  N8N_CALENDAR_GATEWAY_JWT_SECRET: z.string().min(32).max(4096),
  N8N_CALENDAR_GATEWAY_JWT_TTL_SECONDS: positiveIntegerFromEnvironment(1, 120),
});

export const academicEmailEnvironmentSchema = z.object({
  ACADEMIC_EMAIL_PROVIDER: z.enum(["gmail", "imap", "mock"]).default("mock"),
  EMAIL_GMAIL_API_BASE_URL: z.url().default("https://gmail.googleapis.com/gmail/v1"),
  EMAIL_GOOGLE_AUTH_URL: z.url().default("https://accounts.google.com/o/oauth2/v2/auth"),
  EMAIL_GOOGLE_CLIENT_ID: z.string().trim().min(10).max(512),
  EMAIL_GOOGLE_CLIENT_SECRET: secretValueSchema,
  EMAIL_GOOGLE_OAUTH_REDIRECT_URI: z.url(),
  EMAIL_GOOGLE_OAUTH_SCOPES: z
    .string()
    .trim()
    .transform((value) => value.split(/\s+/u))
    .pipe(z.array(z.literal("https://www.googleapis.com/auth/gmail.readonly")).length(1)),
  EMAIL_GOOGLE_TOKEN_URL: z.url().default("https://oauth2.googleapis.com/token"),
  EMAIL_INITIAL_SYNC_DAYS: positiveIntegerFromEnvironment(1, 90).default(14),
  EMAIL_OAUTH_STATE_TTL_SECONDS: positiveIntegerFromEnvironment(60, 600).default(600),
  EMAIL_PAGE_SIZE: positiveIntegerFromEnvironment(1, 100).default(25),
  EMAIL_REQUEST_TIMEOUT_MS: positiveIntegerFromEnvironment(100, 60_000).default(15_000),
  EMAIL_SYNC_MAX_PAGES: positiveIntegerFromEnvironment(1, 20).default(3),
  EMAIL_TOKEN_ENCRYPTION_KEY: googleEncryptionKeySchema,
  EMAIL_TOKEN_ENCRYPTION_KEY_VERSION: positiveIntegerFromEnvironment(1, 2_147_483_647),
  N8N_EMAIL_GATEWAY_JWT_AUDIENCE: z.string().trim().min(1).max(100),
  N8N_EMAIL_GATEWAY_JWT_ISSUER: z.string().trim().min(1).max(100),
  N8N_EMAIL_GATEWAY_JWT_SECRET: z.string().min(32).max(4096),
  N8N_EMAIL_GATEWAY_JWT_TTL_SECONDS: positiveIntegerFromEnvironment(1, 120),
});

export const automationOperationSchema = z.literal("integration.ping");
export const automationRequestIdSchema = z.uuid();
export const automationIdempotencyKeySchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/);
export const automationPingPayloadSchema = z
  .object({ message: z.literal("AkademikZihin integration check") })
  .strict();

export const automationRequestSchema = z
  .object({
    context: z
      .object({
        locale: z.string().trim().min(2).max(35),
        source: z.literal("web"),
        timezone: z.string().trim().min(1).max(64),
      })
      .strict(),
    correlationId: automationRequestIdSchema,
    idempotencyKey: automationIdempotencyKeySchema,
    issuedAt: z.iso.datetime({ offset: true }),
    nonce: automationRequestIdSchema,
    operation: automationOperationSchema,
    payload: automationPingPayloadSchema,
    requestId: automationRequestIdSchema,
    schemaVersion: z.literal("1"),
    user: z.object({ id: automationRequestIdSchema }).strict(),
  })
  .strict();

export const automationErrorCodeSchema = z.enum([
  "AUTOMATION_AUTH_FAILED",
  "AUTOMATION_DATABASE_ERROR",
  "AUTOMATION_DUPLICATE_REQUEST",
  "AUTOMATION_EXECUTION_FAILED",
  "AUTOMATION_INVALID_REQUEST",
  "AUTOMATION_REPLAY_REJECTED",
  "AUTOMATION_RESPONSE_INVALID",
  "AUTOMATION_TIMEOUT",
  "AUTOMATION_UNAVAILABLE",
  "AUTOMATION_UNKNOWN_ERROR",
  "AUTOMATION_UNSUPPORTED_SCHEMA",
]);

export const automationSuccessResponseSchema = z
  .object({
    correlationId: automationRequestIdSchema,
    data: z
      .object({ pong: z.literal(true), receivedAt: z.iso.datetime({ offset: true }) })
      .strict(),
    duplicate: z.boolean(),
    executionId: z.string().max(100).nullable(),
    ok: z.literal(true),
    operation: automationOperationSchema,
    requestId: automationRequestIdSchema,
    schemaVersion: z.literal("1"),
  })
  .strict();

export const automationErrorResponseSchema = z
  .object({
    correlationId: automationRequestIdSchema.nullable(),
    error: z
      .object({
        code: automationErrorCodeSchema,
        message: z.string().min(1).max(500),
        retryable: z.boolean(),
      })
      .strict(),
    ok: z.literal(false),
    operation: automationOperationSchema,
    requestId: automationRequestIdSchema.nullable(),
    schemaVersion: z.literal("1"),
  })
  .strict();

export const automationResponseSchema = z.discriminatedUnion("ok", [
  automationSuccessResponseSchema,
  automationErrorResponseSchema,
]);

export const isIssuedAtWithinWindow = (
  issuedAt: string,
  now = new Date(),
  maximumPastSeconds = 120,
  maximumFutureSeconds = 30,
): boolean => {
  const timestamp = Date.parse(issuedAt);
  if (!Number.isFinite(timestamp)) return false;
  const differenceSeconds = (timestamp - now.getTime()) / 1000;
  return differenceSeconds >= -maximumPastSeconds && differenceSeconds <= maximumFutureSeconds;
};

export type AppRuntimeEnvironment = z.infer<typeof appRuntimeEnvironmentSchema>;
export type BotRuntimeEnvironment = z.infer<typeof botRuntimeEnvironmentSchema>;
export type TelegramBotEnvironment = z.infer<typeof telegramBotEnvironmentSchema>;
export type AcademicTaskDraftInput = z.infer<typeof academicTaskDraftSchema>;
export type SupabaseCliEnvironment = z.infer<typeof supabaseCliEnvironmentSchema>;
export type SupabaseAdminEnvironment = z.infer<typeof supabaseAdminEnvironmentSchema>;
export type SupabaseServerEnvironment = z.infer<typeof supabaseServerEnvironmentSchema>;
export type SupabaseTestEnvironment = z.infer<typeof supabaseTestEnvironmentSchema>;
export type SupabaseWebEnvironment = z.infer<typeof supabaseWebEnvironmentSchema>;
export type AutomationServerEnvironment = z.infer<typeof automationServerEnvironmentSchema>;
export type GoogleCalendarEnvironment = z.infer<typeof googleCalendarEnvironmentSchema>;
export type AcademicEmailEnvironment = z.infer<typeof academicEmailEnvironmentSchema>;
export type AutomationRequestInput = z.infer<typeof automationRequestSchema>;
export type AutomationResponseInput = z.infer<typeof automationResponseSchema>;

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

export const loadAutomationServerEnvironment = (
  input: Record<string, string | undefined>,
): AutomationServerEnvironment =>
  validateEnvironment(automationServerEnvironmentSchema, input, "n8n otomasyon sunucusu");

export const loadGoogleCalendarEnvironment = (
  input: Record<string, string | undefined>,
): GoogleCalendarEnvironment =>
  validateEnvironment(googleCalendarEnvironmentSchema, input, "Google Calendar sunucusu");

export const loadAcademicEmailEnvironment = (
  input: Record<string, string | undefined>,
): AcademicEmailEnvironment =>
  validateEnvironment(academicEmailEnvironmentSchema, input, "Akademik e-posta sunucusu");

export const loadBotEnvironment = (
  input: Record<string, string | undefined>,
): BotRuntimeEnvironment => validateEnvironment(botRuntimeEnvironmentSchema, input, "Telegram bot");

export const loadTelegramBotEnvironment = (
  input: Record<string, string | undefined>,
): TelegramBotEnvironment =>
  validateEnvironment(telegramBotEnvironmentSchema, input, "Telegram bot canlÄ± entegrasyonu");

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
