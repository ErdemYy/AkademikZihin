import { describe, expect, it, vi } from "vitest";

import { startBot } from "../src/app.js";

describe("startBot", () => {
  it("token kullanmadan güvenli sağlık durumu üretir", () => {
    const info = vi.fn();
    const runtime = startBot({
      environment: {
        APP_ENV: "test",
        APP_TIMEZONE: "Europe/Istanbul",
      },
      logger: { info },
      now: () => new Date("2026-07-14T06:00:00.000Z"),
    });

    expect(runtime.health).toEqual({
      checkedAt: "2026-07-14T06:00:00.000Z",
      service: "telegram-bot",
      status: "ok",
      version: "0.1.0",
    });
    expect(info).toHaveBeenCalledWith(expect.stringContaining("Telegram bağlantısı etkin değil"));
  });

  it("eksik ortam değişkeninde başlamaz", () => {
    expect(() => startBot({ environment: {}, logger: { info: vi.fn() } })).toThrow(
      "Telegram bot ortam değişkenleri geçersiz",
    );
  });
});
