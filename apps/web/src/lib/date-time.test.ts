import { describe, expect, it } from "vitest";

import { localDateTimeToUtc, utcToLocalInput } from "./date-time";

describe("date-time", () => {
  it("Europe/Istanbul yerel saatini UTC'ye dönüştürür", () =>
    expect(localDateTimeToUtc("2026-07-14T15:30")).toBe("2026-07-14T12:30:00.000Z"));
  it("UTC saatini Europe/Istanbul form değerine dönüştürür", () =>
    expect(utcToLocalInput("2026-01-12T06:15:00.000Z")).toBe("2026-01-12T09:15"));
  it("dönüşüm turunda değeri korur", () => {
    const local = "2026-11-05T18:45";
    expect(utcToLocalInput(localDateTimeToUtc(local))).toBe(local);
  });
});
