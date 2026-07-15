import type {
  NormalizedTelegramUpdate,
  TelegramActor,
  TelegramCommand,
} from "@akademikzihin/shared-types";
import { telegramCommandSchema } from "@akademikzihin/validation";

type UnknownRecord = Record<string, unknown>;

const record = (value: unknown): UnknownRecord | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null;

const integerString = (value: unknown): string | null => {
  if (typeof value === "number" && Number.isSafeInteger(value)) return String(value);
  if (typeof value === "string" && /^-?\d+$/.test(value)) return value;
  return null;
};

const parseActor = (fromValue: unknown, chatValue: unknown): TelegramActor | null => {
  const from = record(fromValue);
  const chat = record(chatValue);
  if (!from || !chat) return null;
  const userId = integerString(from.id);
  const chatId = integerString(chat.id);
  if (!userId || !chatId) return null;
  const firstName = typeof from.first_name === "string" ? from.first_name : "";
  const lastName = typeof from.last_name === "string" ? from.last_name : "";
  return {
    chatId,
    displayName: `${firstName} ${lastName}`.trim() || "Telegram kullanıcısı",
    isPrivateChat: chat.type === "private" && chatId === userId,
    userId,
    username: typeof from.username === "string" ? from.username : null,
  };
};

export const parseCommand = (
  text: string,
): { command: TelegramCommand | null; startParameter: string | null } => {
  const match = text.trim().match(/^\/([a-zA-ZçğıöşüÇĞİÖŞÜ]+)(?:@[A-Za-z0-9_]+)?(?:\s+(.+))?$/u);
  if (!match) return { command: null, startParameter: null };
  const aliases: Record<string, string> = {
    help: "yardim",
    today: "bugun",
    courses: "dersler",
    assignments: "odevler",
    exams: "sinavlar",
    connection: "baglanti",
    cancel: "iptal",
  };
  const name = (match[1] ?? "").toLocaleLowerCase("tr-TR");
  const parsed = telegramCommandSchema.safeParse(aliases[name] ?? name);
  return {
    command: parsed.success ? parsed.data : null,
    startParameter: parsed.success && parsed.data === "start" ? (match[2]?.trim() ?? null) : null,
  };
};

export const normalizeTelegramUpdate = (input: unknown): NormalizedTelegramUpdate => {
  const update = record(input);
  const updateId = integerString(update?.update_id);
  if (!update || !updateId) throw new Error("TELEGRAM_UPDATE_INVALID");
  const message = record(update.message);
  if (message) {
    const text = typeof message.text === "string" ? message.text.slice(0, 4_096) : null;
    const command = text ? parseCommand(text) : { command: null, startParameter: null };
    return {
      actor: parseActor(message.from, message.chat),
      callbackData: null,
      callbackQueryId: null,
      command: command.command,
      kind: "message",
      messageId: integerString(message.message_id),
      startParameter: command.startParameter,
      text,
      updateId,
    };
  }
  const callback = record(update.callback_query);
  if (callback) {
    const callbackMessage = record(callback.message);
    return {
      actor: parseActor(callback.from, callbackMessage?.chat),
      callbackData: typeof callback.data === "string" ? callback.data.slice(0, 64) : null,
      callbackQueryId: typeof callback.id === "string" ? callback.id : null,
      command: null,
      kind: "callback_query",
      messageId: integerString(callbackMessage?.message_id),
      startParameter: null,
      text: null,
      updateId,
    };
  }
  return {
    actor: null,
    callbackData: null,
    callbackQueryId: null,
    command: null,
    kind: "unsupported",
    messageId: null,
    startParameter: null,
    text: null,
    updateId,
  };
};

export const parseCallbackData = (
  value: string,
): { decision: "confirm" | "reject"; token: string } | null => {
  const match = value.match(/^az1:(confirm|reject):([A-Za-z0-9_-]{16,43})$/);
  return match ? { decision: match[1] as "confirm" | "reject", token: match[2] as string } : null;
};
