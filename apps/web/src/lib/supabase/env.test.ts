import { EnvironmentValidationError } from "@akademikzihin/validation";
import { describe, expect, it } from "vitest";

import { getSupabaseServerEnvironment, getSupabaseWebEnvironment } from "./env";

describe("Supabase web yapılandırması", () => {
  it("browser ve server ortamlarını ayrı doğrular", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "sb_publishable_test";
    process.env.SUPABASE_URL = "http://127.0.0.1:54321";
    process.env.SUPABASE_ANON_KEY = "anon-test";

    expect(getSupabaseWebEnvironment().NEXT_PUBLIC_SUPABASE_ANON_KEY).toBe("sb_publishable_test");
    expect(getSupabaseServerEnvironment().SUPABASE_ANON_KEY).toBe("anon-test");
  });

  it("eksik anahtarı yalnızca alan adıyla bildirir", () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";

    expect(() => getSupabaseWebEnvironment()).toThrow(EnvironmentValidationError);
  });
});
