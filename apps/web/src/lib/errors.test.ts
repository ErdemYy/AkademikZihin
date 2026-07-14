import { describe, expect, it } from "vitest";

import { mapSupabaseError } from "./errors";

describe("mapSupabaseError", () => {
  it.each([
    ["23503", "CONFLICT"],
    ["23505", "CONFLICT"],
    ["23514", "VALIDATION_ERROR"],
    ["42501", "FORBIDDEN"],
    ["PGRST116", "NOT_FOUND"],
  ])("%s kodunu güvenli uygulama hatasına çevirir", (code, expected) =>
    expect(mapSupabaseError({ code }).code).toBe(expected),
  );
  it("bilinmeyen hatada iç ayrıntıyı sızdırmaz", () =>
    expect(mapSupabaseError({ code: "XX", message: "secret table" }).message).not.toContain(
      "secret table",
    ));
});
