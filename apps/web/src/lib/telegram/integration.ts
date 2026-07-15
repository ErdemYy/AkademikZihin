import "server-only";

import { createHash, randomBytes } from "node:crypto";

const BOT_USERNAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{4,31}$/;

export const getTelegramBotUsername = (): string | null => {
  const username = process.env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, "") ?? "";
  return BOT_USERNAME_PATTERN.test(username) ? username : null;
};

export const issueTelegramLinkMaterial = (now = new Date()) => {
  const token = randomBytes(24).toString("base64url");
  const ttl = Number(process.env.TELEGRAM_LINK_TOKEN_TTL_SECONDS ?? "600");
  const ttlSeconds = Number.isInteger(ttl) && ttl >= 60 && ttl <= 900 ? ttl : 600;
  return {
    expiresAt: new Date(now.getTime() + ttlSeconds * 1_000).toISOString(),
    token,
    tokenHash: createHash("sha256").update(token).digest("hex"),
  };
};

export const createTelegramDeepLink = (username: string, token: string): string => {
  if (!BOT_USERNAME_PATTERN.test(username) || !/^[A-Za-z0-9_-]{32}$/.test(token)) {
    throw new Error("TELEGRAM_LINK_CONFIGURATION_INVALID");
  }
  return `https://t.me/${username}?start=${encodeURIComponent(token)}`;
};
