import { describe, expect, it } from "vitest";

import {
  automationRequestSchema,
  automationResponseSchema,
  EnvironmentValidationError,
  isIssuedAtWithinWindow,
  loadAppEnvironment,
  loadAutomationServerEnvironment,
  loadGoogleCalendarEnvironment,
  loadSupabaseAdminEnvironment,
  loadSupabaseCliEnvironment,
  loadSupabaseServerEnvironment,
  loadSupabaseTestEnvironment,
  loadSupabaseWebEnvironment,
  notificationEnvironmentSchema,
} from "../src/index.js";

describe("loadAppEnvironment", () => {
  it("geçerli geliştirme ortamını doğrular", () => {
    const environment = loadAppEnvironment({
      APP_ENV: "development",
      APP_TIMEZONE: "Europe/Istanbul",
      APP_URL: "http://localhost:3000",
    });

    expect(environment.APP_ENV).toBe("development");
    expect(environment.APP_TIMEZONE).toBe("Europe/Istanbul");
  });

  it("eksik alanları değerleri sızdırmadan bildirir", () => {
    const secretLikeValue = "bu-deger-hata-mesajinda-gorunmemeli";

    expect(() =>
      loadAppEnvironment({
        APP_ENV: "development",
        APP_TIMEZONE: secretLikeValue,
      }),
    ).toThrow(EnvironmentValidationError);

    try {
      loadAppEnvironment({ APP_ENV: "development", APP_TIMEZONE: secretLikeValue });
    } catch (error) {
      expect(error).toBeInstanceOf(EnvironmentValidationError);
      expect((error as Error).message).toContain("APP_URL");
      expect((error as Error).message).not.toContain(secretLikeValue);
    }
  });
});

describe("Bildirim ortamı", () => {
  const environment = {
    EMAIL_API_BASE_URL: "http://127.0.0.1:4030/email/",
    EMAIL_FROM: "bildirim@example.test",
    EMAIL_PROVIDER: "mock",
    EMAIL_PROVIDER_API_KEY: "mock-email-provider-key",
    FCM_API_BASE_URL: "http://127.0.0.1:4030/fcm/v1/",
    FCM_PROVIDER: "mock",
    FIREBASE_CLIENT_EMAIL: "firebase@example.test",
    FIREBASE_PRIVATE_KEY: "mock-private-key-value",
    FIREBASE_PROJECT_ID: "mock-project",
    FIREBASE_TOKEN_URL: "http://127.0.0.1:4030/token",
    N8N_NOTIFICATION_GATEWAY_JWT_AUDIENCE: "akademikzihin-notification-gateway",
    N8N_NOTIFICATION_GATEWAY_JWT_ISSUER: "akademikzihin-n8n",
    N8N_NOTIFICATION_GATEWAY_JWT_SECRET: "n".repeat(32),
    N8N_NOTIFICATION_GATEWAY_JWT_TTL_SECONDS: "60",
    NOTIFICATION_REQUEST_TIMEOUT_MS: "1000",
    NOTIFICATION_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 8).toString("base64url"),
    NOTIFICATION_TOKEN_ENCRYPTION_KEY_VERSION: "1",
  } as const;

  it("mock provider sözleşmesini ve canonical 256-bit key'i kabul eder", () => {
    const parsed = notificationEnvironmentSchema.parse(environment);
    expect(parsed.NOTIFICATION_REQUEST_TIMEOUT_MS).toBe(1000);
    expect(parsed.NOTIFICATION_TOKEN_ENCRYPTION_KEY_VERSION).toBe(1);
  });

  it("kısa token encryption key ve uzun JWT TTL değerini reddeder", () => {
    expect(
      notificationEnvironmentSchema.safeParse({
        ...environment,
        N8N_NOTIFICATION_GATEWAY_JWT_TTL_SECONDS: "121",
        NOTIFICATION_TOKEN_ENCRYPTION_KEY: "short",
      }).success,
    ).toBe(false);
  });
});

describe("automation sözleşmesi", () => {
  const request = {
    context: { locale: "tr-TR", source: "web", timezone: "Europe/Istanbul" },
    correlationId: "10000000-0000-4000-8000-000000000001",
    idempotencyKey: "integration.ping:test:one",
    issuedAt: "2026-07-15T06:00:00.000Z",
    nonce: "20000000-0000-4000-8000-000000000001",
    operation: "integration.ping",
    payload: { message: "AkademikZihin integration check" },
    requestId: "10000000-0000-4000-8000-000000000001",
    schemaVersion: "1",
    user: { id: "00000000-0000-4000-8000-000000000001" },
  };

  it("request ve response şemalarını strict doğrular", () => {
    expect(automationRequestSchema.safeParse(request).success).toBe(true);
    expect(automationRequestSchema.safeParse({ ...request, operation: "arbitrary" }).success).toBe(
      false,
    );
    expect(
      automationResponseSchema.safeParse({
        correlationId: request.correlationId,
        data: { pong: true, receivedAt: request.issuedAt },
        duplicate: false,
        executionId: null,
        ok: true,
        operation: request.operation,
        requestId: request.requestId,
        schemaVersion: "1",
      }).success,
    ).toBe(true);
  });

  it("timestamp geçmiş ve gelecek sınırlarını uygular", () => {
    const now = new Date("2026-07-15T06:02:00.000Z");
    expect(isIssuedAtWithinWindow("2026-07-15T06:00:00.000Z", now)).toBe(true);
    expect(isIssuedAtWithinWindow("2026-07-15T05:59:59.999Z", now)).toBe(false);
    expect(isIssuedAtWithinWindow("2026-07-15T06:02:30.000Z", now)).toBe(true);
    expect(isIssuedAtWithinWindow("2026-07-15T06:02:30.001Z", now)).toBe(false);
  });

  it("server-only n8n env sınırlarını doğrular ve secret sızdırmaz", () => {
    const environment = {
      N8N_INTERNAL_BASE_URL: "http://127.0.0.1:5678",
      N8N_MAX_PAYLOAD_BYTES: "65536",
      N8N_REQUEST_TIMEOUT_MS: "10000",
      N8N_WEBHOOK_JWT_AUDIENCE: "akademikzihin-n8n",
      N8N_WEBHOOK_JWT_ISSUER: "akademikzihin-web",
      N8N_WEBHOOK_JWT_SECRET: "x".repeat(32),
      N8N_WEBHOOK_JWT_TTL_SECONDS: "60",
      N8N_WEBHOOK_PATH_PREFIX: "/webhook",
    };
    expect(loadAutomationServerEnvironment(environment).N8N_WEBHOOK_JWT_TTL_SECONDS).toBe(60);
    expect(() =>
      loadAutomationServerEnvironment({
        ...environment,
        N8N_WEBHOOK_JWT_SECRET: "secret-value-must-not-leak",
        N8N_WEBHOOK_JWT_TTL_SECONDS: "121",
      }),
    ).toThrowError(expect.not.stringContaining("secret-value-must-not-leak"));
  });
});

describe("Supabase ortamları", () => {
  const publicEnvironment = {
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_test",
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  };

  it("web, sunucu, CLI ve test kapsamlarını ayrı doğrular", () => {
    expect(loadSupabaseWebEnvironment(publicEnvironment).NEXT_PUBLIC_SUPABASE_URL).toBe(
      "http://127.0.0.1:54321",
    );
    expect(
      loadSupabaseServerEnvironment({
        SUPABASE_ANON_KEY: "anon-test",
        SUPABASE_URL: "http://127.0.0.1:54321",
      }).SUPABASE_URL,
    ).toBe("http://127.0.0.1:54321");
    expect(
      loadSupabaseCliEnvironment({
        SUPABASE_ACCESS_TOKEN: "access-test",
        SUPABASE_DB_PASSWORD: "database-test",
        SUPABASE_PROJECT_REF: "abcdefghijklmnopqrst",
      }).SUPABASE_PROJECT_REF,
    ).toBe("abcdefghijklmnopqrst");
    expect(
      loadSupabaseTestEnvironment({
        ...publicEnvironment,
        SUPABASE_ANON_KEY: "anon-test",
        SUPABASE_URL: "http://127.0.0.1:54321",
      }).SUPABASE_URL,
    ).toBe("http://127.0.0.1:54321");
  });

  it("secret değerini hata mesajına yazmaz", () => {
    const secret = "service-role-secret-that-must-not-leak";

    expect(() =>
      loadSupabaseAdminEnvironment({
        SUPABASE_ANON_KEY: "anon-test",
        SUPABASE_SERVICE_ROLE_KEY: secret,
        SUPABASE_URL: "gecersiz-url",
      }),
    ).toThrowError(expect.not.stringContaining(secret));
  });
});

describe("Google Calendar ortamı", () => {
  const environment = {
    GOOGLE_CALENDAR_API_BASE_URL: "https://www.googleapis.com/calendar/v3",
    GOOGLE_CALENDAR_ASSIGNMENT_BLOCK_MINUTES: "15",
    GOOGLE_CALENDAR_AUTH_URL: "https://accounts.google.com/o/oauth2/v2/auth",
    GOOGLE_CALENDAR_DEFAULT_EXAM_DURATION_MINUTES: "120",
    GOOGLE_CALENDAR_NAME: "AkademikZihin",
    GOOGLE_CALENDAR_REQUEST_TIMEOUT_MS: "15000",
    GOOGLE_CALENDAR_TIMEZONE: "Europe/Istanbul",
    GOOGLE_CALENDAR_TOKEN_URL: "https://oauth2.googleapis.com/token",
    GOOGLE_CLIENT_ID: "mock-google-client-id",
    GOOGLE_CLIENT_SECRET: "mock-google-client-secret",
    GOOGLE_OAUTH_REDIRECT_URI: "http://localhost:3000/api/integrations/google-calendar/callback",
    GOOGLE_OAUTH_SCOPES: "https://www.googleapis.com/auth/calendar.app.created",
    GOOGLE_OAUTH_STATE_TTL_SECONDS: "600",
    GOOGLE_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64url"),
    GOOGLE_TOKEN_ENCRYPTION_KEY_VERSION: "1",
    N8N_CALENDAR_GATEWAY_JWT_AUDIENCE: "akademikzihin-calendar-gateway",
    N8N_CALENDAR_GATEWAY_JWT_ISSUER: "akademikzihin-n8n",
    N8N_CALENDAR_GATEWAY_JWT_SECRET: "g".repeat(32),
    N8N_CALENDAR_GATEWAY_JWT_TTL_SECONDS: "60",
  };

  it("minimum scope ve 256-bit key kabul eder", () => {
    const parsed = loadGoogleCalendarEnvironment(environment);
    expect(parsed.GOOGLE_OAUTH_SCOPES).toEqual([
      "https://www.googleapis.com/auth/calendar.app.created",
    ]);
    expect(parsed.GOOGLE_TOKEN_ENCRYPTION_KEY_VERSION).toBe(1);
  });

  it("geniş scope ve kısa key'i değerleri sızdırmadan reddeder", () => {
    const leaked = "short-secret";
    expect(() =>
      loadGoogleCalendarEnvironment({
        ...environment,
        GOOGLE_OAUTH_SCOPES: "https://www.googleapis.com/auth/calendar",
        GOOGLE_TOKEN_ENCRYPTION_KEY: leaked,
      }),
    ).toThrowError(expect.not.stringContaining(leaked));
  });
});
