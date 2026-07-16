import "server-only";

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

import { z } from "zod";

import { getAcademicEmailEnvironment } from "./env";

const envelopeSchema = z
  .object({
    algorithm: z.literal("A256GCM"),
    ciphertext: z.string().min(1),
    iv: z.string().min(16),
    tag: z.string().min(20),
    version: z.number().int().positive(),
  })
  .strict();

const key = () =>
  Buffer.from(getAcademicEmailEnvironment().EMAIL_TOKEN_ENCRYPTION_KEY, "base64url");

export const encryptEmailSecret = (plaintext: string, aad: string) => {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(aad));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return {
    algorithm: "A256GCM" as const,
    ciphertext: ciphertext.toString("base64url"),
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
    version: getAcademicEmailEnvironment().EMAIL_TOKEN_ENCRYPTION_KEY_VERSION,
  };
};

export const decryptEmailSecret = (value: unknown, aad: string): string => {
  const envelope = envelopeSchema.parse(value);
  if (envelope.version !== getAcademicEmailEnvironment().EMAIL_TOKEN_ENCRYPTION_KEY_VERSION)
    throw new Error("EMAIL_KEY_VERSION_UNAVAILABLE");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(envelope.iv, "base64url"));
  decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(Buffer.from(envelope.tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
};
