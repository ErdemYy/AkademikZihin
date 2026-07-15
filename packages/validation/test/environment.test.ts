import { describe, expect, it } from "vitest";

import {
  automationRequestSchema,
  automationResponseSchema,
  EnvironmentValidationError,
  isIssuedAtWithinWindow,
  loadAppEnvironment,
  loadAutomationServerEnvironment,
  loadSupabaseAdminEnvironment,
  loadSupabaseCliEnvironment,
  loadSupabaseServerEnvironment,
  loadSupabaseTestEnvironment,
  loadSupabaseWebEnvironment,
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
