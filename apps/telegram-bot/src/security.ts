import { createHash, randomBytes } from "node:crypto";

export const sha256 = (value: string): string => createHash("sha256").update(value).digest("hex");

export const createOpaqueToken = (bytes = 24): string => randomBytes(bytes).toString("base64url");

export const createTelegramDeepLink = (username: string, token: string): string => {
  const normalized = username.replace(/^@/, "");
  if (!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(normalized) || !/^[A-Za-z0-9_-]{16,64}$/.test(token))
    throw new Error("TELEGRAM_DEEP_LINK_INVALID");
  return `https://t.me/${normalized}?start=${encodeURIComponent(token)}`;
};

export const isWithinRateLimit = (
  timestamps: readonly Date[],
  maximum: number,
  now = new Date(),
  windowMs = 60 * 60 * 1_000,
): boolean =>
  timestamps.filter((timestamp) => now.getTime() - timestamp.getTime() < windowMs).length < maximum;

export const escapeTelegramHtml = (value: string): string =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export const redactSecrets = (value: string, secrets: readonly (string | undefined)[]): string =>
  secrets.reduce<string>(
    (result, secret) => (secret ? result.replaceAll(secret, "[REDACTED]") : result),
    value,
  );

export const chunkTelegramText = (value: string, maximum = 4_000): readonly string[] => {
  if (value.length <= maximum) return [value];
  const chunks: string[] = [];
  let remaining = value;
  while (remaining.length > maximum) {
    const newline = remaining.lastIndexOf("\n", maximum);
    const splitAt = newline > maximum / 2 ? newline : maximum;
    chunks.push(remaining.slice(0, splitAt));
    remaining = remaining.slice(splitAt).replace(/^\n/, "");
  }
  if (remaining) chunks.push(remaining);
  return chunks;
};
