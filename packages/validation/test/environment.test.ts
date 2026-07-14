import { describe, expect, it } from "vitest";

import {
  EnvironmentValidationError,
  loadAppEnvironment,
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
