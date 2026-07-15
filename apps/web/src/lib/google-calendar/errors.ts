export type GoogleCalendarErrorCode =
  | "GOOGLE_AUTH_FAILED"
  | "GOOGLE_CONFLICT"
  | "GOOGLE_EVENT_NOT_FOUND"
  | "GOOGLE_FORBIDDEN"
  | "GOOGLE_INVALID_RESPONSE"
  | "GOOGLE_QUOTA_EXCEEDED"
  | "GOOGLE_REAUTHORIZATION_REQUIRED"
  | "GOOGLE_SYNC_TOKEN_EXPIRED"
  | "GOOGLE_TIMEOUT"
  | "GOOGLE_TRANSIENT"
  | "GOOGLE_UNAVAILABLE";

export class GoogleCalendarError extends Error {
  public constructor(
    public readonly code: GoogleCalendarErrorCode,
    public readonly retryable: boolean,
    public readonly status: number | null = null,
  ) {
    super(safeGoogleErrorMessage(code));
    this.name = "GoogleCalendarError";
  }
}

export const safeGoogleErrorMessage = (code: GoogleCalendarErrorCode): string => {
  const messages: Record<GoogleCalendarErrorCode, string> = {
    GOOGLE_AUTH_FAILED: "Google yetkilendirmesi tamamlanamadı.",
    GOOGLE_CONFLICT: "Takvimde dışarıdan bir değişiklik algılandı.",
    GOOGLE_EVENT_NOT_FOUND: "Google Calendar etkinliği bulunamadı.",
    GOOGLE_FORBIDDEN: "Google Calendar izni bu işlem için yetersiz.",
    GOOGLE_INVALID_RESPONSE: "Google Calendar geçersiz bir yanıt döndürdü.",
    GOOGLE_QUOTA_EXCEEDED: "Google Calendar istek limiti geçici olarak aşıldı.",
    GOOGLE_REAUTHORIZATION_REQUIRED: "Google Calendar bağlantısının yenilenmesi gerekiyor.",
    GOOGLE_SYNC_TOKEN_EXPIRED: "Google Calendar artımlı senkronizasyon belirteci yenilenmeli.",
    GOOGLE_TIMEOUT: "Google Calendar isteği zaman aşımına uğradı.",
    GOOGLE_TRANSIENT: "Google Calendar geçici bir hata döndürdü.",
    GOOGLE_UNAVAILABLE: "Google Calendar servisine ulaşılamadı.",
  };
  return messages[code];
};

export const mapGoogleStatus = (status: number, providerCode?: string): GoogleCalendarError => {
  if (status === 401 || providerCode === "invalid_grant")
    return new GoogleCalendarError("GOOGLE_REAUTHORIZATION_REQUIRED", false, status);
  if (status === 403) return new GoogleCalendarError("GOOGLE_FORBIDDEN", false, status);
  if (status === 404) return new GoogleCalendarError("GOOGLE_EVENT_NOT_FOUND", false, status);
  if (status === 410) return new GoogleCalendarError("GOOGLE_SYNC_TOKEN_EXPIRED", false, status);
  if (status === 412) return new GoogleCalendarError("GOOGLE_CONFLICT", false, status);
  if (status === 429) return new GoogleCalendarError("GOOGLE_QUOTA_EXCEEDED", true, status);
  if (status >= 500) return new GoogleCalendarError("GOOGLE_TRANSIENT", true, status);
  return new GoogleCalendarError("GOOGLE_AUTH_FAILED", false, status);
};

export const redactSecrets = (value: string): string =>
  value
    .replace(/(?:access|refresh|id)_token["'=:\s]+[^\s"'&,}]+/giu, "token=[REDACTED]")
    .replace(/Bearer\s+[A-Za-z0-9._~-]+/giu, "Bearer [REDACTED]")
    .replace(/client_secret["'=:\s]+[^\s"'&,}]+/giu, "client_secret=[REDACTED]");
