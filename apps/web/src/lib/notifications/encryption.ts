import "server-only";

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

import { z } from "zod";

import { getNotificationEnvironment } from "./env";

const envelopeSchema = z.object({
  algorithm: z.literal("A256GCM"),
  ciphertext: z.string().min(1),
  iv: z.string().length(16),
  tag: z.string().length(22),
  version: z.number().int().positive(),
});

const key = () =>
  Buffer.from(getNotificationEnvironment().NOTIFICATION_TOKEN_ENCRYPTION_KEY, "base64url");

export const encryptPushToken = (token: string, tokenHash: string) => {
  const environment = getNotificationEnvironment();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(`push-device:${tokenHash}`, "utf8"));
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return {
    algorithm: "A256GCM" as const,
    ciphertext: ciphertext.toString("base64url"),
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
    version: environment.NOTIFICATION_TOKEN_ENCRYPTION_KEY_VERSION,
  };
};

export const decryptPushToken = (input: unknown, tokenHash: string): string => {
  const envelope = envelopeSchema.parse(input);
  if (envelope.version !== getNotificationEnvironment().NOTIFICATION_TOKEN_ENCRYPTION_KEY_VERSION)
    throw new Error("PUSH_TOKEN_KEY_VERSION_UNAVAILABLE");
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(envelope.iv, "base64url"));
    decipher.setAAD(Buffer.from(`push-device:${tokenHash}`, "utf8"));
    decipher.setAuthTag(Buffer.from(envelope.tag, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new Error("PUSH_TOKEN_DECRYPTION_FAILED");
  }
};
