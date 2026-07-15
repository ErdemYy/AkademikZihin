import "server-only";

import type { AutomationErrorCode } from "@akademikzihin/shared-types";

const userMessages: Record<AutomationErrorCode, string> = {
  AUTOMATION_AUTH_FAILED: "İstek güvenlik doğrulamasından geçmedi.",
  AUTOMATION_DATABASE_ERROR: "Otomasyon işlemi tamamlanamadı.",
  AUTOMATION_DUPLICATE_REQUEST: "Bu işlem daha önce tamamlanmış.",
  AUTOMATION_EXECUTION_FAILED: "Otomasyon işlemi tamamlanamadı.",
  AUTOMATION_INVALID_REQUEST: "İstek bilgileri geçersiz.",
  AUTOMATION_REPLAY_REJECTED: "İstek güvenlik doğrulamasından geçmedi.",
  AUTOMATION_RESPONSE_INVALID: "Otomasyon servisinden geçersiz yanıt alındı.",
  AUTOMATION_TIMEOUT: "Otomasyon servisi zamanında yanıt vermedi.",
  AUTOMATION_UNAVAILABLE: "Otomasyon servisine şu anda ulaşılamıyor.",
  AUTOMATION_UNKNOWN_ERROR: "Otomasyon işlemi tamamlanamadı.",
  AUTOMATION_UNSUPPORTED_SCHEMA: "İstek bilgileri geçersiz.",
};

export class AutomationClientError extends Error {
  public constructor(
    public readonly code: AutomationErrorCode,
    public readonly retryable: boolean,
    public readonly requestId?: string,
  ) {
    super(userMessages[code]);
    this.name = "AutomationClientError";
  }
}

export const mapAutomationHttpStatus = (status: number): AutomationErrorCode => {
  switch (status) {
    case 400:
      return "AUTOMATION_INVALID_REQUEST";
    case 401:
      return "AUTOMATION_AUTH_FAILED";
    case 409:
      return "AUTOMATION_REPLAY_REJECTED";
    case 422:
      return "AUTOMATION_UNSUPPORTED_SCHEMA";
    case 500:
      return "AUTOMATION_EXECUTION_FAILED";
    case 502:
      return "AUTOMATION_RESPONSE_INVALID";
    case 503:
      return "AUTOMATION_UNAVAILABLE";
    case 504:
      return "AUTOMATION_TIMEOUT";
    default:
      return "AUTOMATION_UNKNOWN_ERROR";
  }
};

const sensitiveKeyPattern =
  /authorization|cookie|set-cookie|access[_-]?token|refresh[_-]?token|api[_-]?key|apikey|secret|password|service[_-]?role|private[_-]?key|jwt/i;

export const redactSensitiveValues = (value: unknown, depth = 0): unknown => {
  if (depth > 8) return "[REDACTED_DEPTH]";
  if (Array.isArray(value)) return value.map((item) => redactSensitiveValues(item, depth + 1));
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, nestedValue]) => [
        key,
        sensitiveKeyPattern.test(key)
          ? "[REDACTED]"
          : redactSensitiveValues(nestedValue, depth + 1),
      ]),
    );
  }
  if (typeof value === "string" && value.length > 500) return `${value.slice(0, 500)}…`;
  return value;
};
