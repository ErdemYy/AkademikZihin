import { once } from "node:events";

import { academicTaskDraftSchema } from "@akademikzihin/validation";
import { afterEach, describe, expect, it } from "vitest";

import {
  formatAssignmentPreview,
  formatExamPreview,
  matchCourse,
  normalizeCourseQuery,
  zonedDateTimeToUtc,
} from "../src/academic.js";
import { createMockIntegrationServer } from "../src/mock-server.js";
import {
  chunkTelegramText,
  createOpaqueToken,
  createTelegramDeepLink,
  escapeTelegramHtml,
  isWithinRateLimit,
  redactSecrets,
  sha256,
} from "../src/security.js";
import { TelegramApiError, TelegramClient } from "../src/telegram-client.js";
import { normalizeTelegramUpdate, parseCallbackData, parseCommand } from "../src/updates.js";

const servers: ReturnType<typeof createMockIntegrationServer>["server"][] = [];
afterEach(() => servers.splice(0).forEach((server) => server.close()));

describe("Telegram güvenlik ve sözleşme yardımcıları", () => {
  it("komut ve start parametresini bot suffix'iyle ayrıştırır", () => {
    expect(parseCommand("/start@AkademikZihinDevBot abc_123")).toEqual({
      command: "start",
      startParameter: "abc_123",
    });
    expect(parseCommand("/today").command).toBe("bugun");
  });

  it("büyük Telegram ID'lerini string olarak ve private chat durumunu korur", () => {
    const update = normalizeTelegramUpdate({
      message: {
        chat: { id: "900719925474099300", type: "private" },
        from: { first_name: "Test", id: "900719925474099300" },
        message_id: 8,
        text: "/bugun",
      },
      update_id: "900719925474099301",
    });
    expect(update.updateId).toBe("900719925474099301");
    expect(update.actor?.isPrivateChat).toBe(true);
    expect(update.command).toBe("bugun");
  });

  it("grup chat ve callback update tiplerini güvenli algılar", () => {
    const group = normalizeTelegramUpdate({
      message: {
        chat: { id: -20, type: "group" },
        from: { id: 10 },
        message_id: 1,
        text: "/start x",
      },
      update_id: 2,
    });
    expect(group.actor?.isPrivateChat).toBe(false);
    expect(parseCallbackData("az1:confirm:abcdefghijklmnop")).toEqual({
      decision: "confirm",
      token: "abcdefghijklmnop",
    });
    expect(parseCallbackData("confirm:bad")).toBeNull();
  });

  it("HTML, hash, chunk ve redaksiyon işlemlerini uygular", () => {
    expect(escapeTelegramHtml("<b>&")).toBe("&lt;b&gt;&amp;");
    expect(sha256("tek-kullanimlik")).toHaveLength(64);
    expect(chunkTelegramText("a".repeat(8_001))).toHaveLength(3);
    expect(redactSecrets("token=secret-value", ["secret-value"])).toBe("token=[REDACTED]");
  });

  it("kriptografik link/callback materyali ve deep link üretir", () => {
    const token = createOpaqueToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(sha256(token)).toHaveLength(64);
    expect(createTelegramDeepLink("@AkademikZihinDevBot", token)).toBe(
      `https://t.me/AkademikZihinDevBot?start=${token}`,
    );
  });

  it("saatlik oran sınırını kayan pencereyle hesaplar", () => {
    const now = new Date("2026-07-15T09:00:00Z");
    expect(isWithinRateLimit([new Date("2026-07-15T08:30:00Z")], 2, now)).toBe(true);
    expect(
      isWithinRateLimit(
        [new Date("2026-07-15T08:30:00Z"), new Date("2026-07-15T08:45:00Z")],
        2,
        now,
      ),
    ).toBe(false);
  });

  it("dersleri deterministik eşleştirir ve belirsizliği saklamaz", () => {
    const courses = [
      { code: "MAT101", id: "1", name: "Matematik I" },
      { code: "MAT102", id: "2", name: "Matematik II" },
    ];
    expect(normalizeCourseQuery("  MAT-101 ")).toBe("mat 101");
    expect(matchCourse("MAT101", courses).course?.id).toBe("1");
    expect(matchCourse("Matematik", courses).status).toBe("ambiguous");
    expect(matchCourse("Fizik", courses).status).toBe("not_found");
  });

  it("Europe/Istanbul yerel saatini UTC'ye dönüştürür", () => {
    expect(
      zonedDateTimeToUtc({ day: 20, hour: 10, minute: 0, month: 7, year: 2026 }).toISOString(),
    ).toBe("2026-07-20T07:00:00.000Z");
  });

  it("assignment ve exam ön izlemelerini açık tür etiketiyle üretir", () => {
    expect(
      formatAssignmentPreview({ course: "MAT101", dueAt: "17.07.2026 18:00", title: "Ödev" }),
    ).toContain("Ödev ön izlemesi");
    expect(
      formatExamPreview({ course: "FIZ102", examAt: "20.07.2026 10:00", title: "Sınav" }),
    ).toContain("Sınav ön izlemesi");
  });

  it("AI taslak şemasında geçerli ve tutarsız çıktıyı ayırır", () => {
    const valid = {
      assignment: { description: null, dueAt: "2026-07-20T07:00:00.000Z", priority: "medium" },
      confidence: 0.9,
      courseQuery: "MAT101",
      exam: null,
      kind: "assignment",
      needsClarification: false,
      reasoningCode: "ok",
      schemaVersion: "1",
      title: "Ödev",
    };
    expect(academicTaskDraftSchema.safeParse(valid).success).toBe(true);
    expect(
      academicTaskDraftSchema.safeParse({
        ...valid,
        exam: { examAt: null, examType: "other", location: null },
      }).success,
    ).toBe(false);
  });

  it("mock Telegram API'yi çağırır, tokenı kayıttan maskeler ve 403'ü eşler", async () => {
    const mock = createMockIntegrationServer();
    servers.push(mock.server);
    mock.server.listen(0, "127.0.0.1");
    await once(mock.server, "listening");
    const address = mock.server.address();
    if (!address || typeof address === "string") throw new Error("mock server address");
    const token = "123456789:abcdefghijklmnopqrstuvwxyz_ABC";
    const client = new TelegramClient({ baseUrl: `http://127.0.0.1:${address.port}`, token });
    expect(await client.call<{ username: string }>("getMe")).toMatchObject({
      username: "AkademikZihinDevBot",
    });
    expect(mock.requests[0]?.path).not.toContain(token);
    const forbidden = new TelegramClient({
      baseUrl: `http://127.0.0.1:${address.port}?scenario=403`,
      token,
    });
    await expect(forbidden.call("getMe")).rejects.toBeInstanceOf(TelegramApiError);
  });
});
