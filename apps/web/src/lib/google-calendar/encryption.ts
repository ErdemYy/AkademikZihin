import "server-only";

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

import { z } from "zod";

import { getGoogleCalendarEnvironment } from "./env";

export const encryptedEnvelopeSchema = z
  .object({
    algorithm: z.literal("A256GCM"),
    ciphertext: z.string().regex(/^[A-Za-z0-9_-]+$/),
    iv: z.string().regex(/^[A-Za-z0-9_-]{16}$/),
    tag: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
    version: z.number().int().positive(),
  })
  .strict();

export type EncryptedEnvelope = z.infer<typeof encryptedEnvelopeSchema>;

const getKey = (): Buffer =>
  Buffer.from(getGoogleCalendarEnvironment().GOOGLE_TOKEN_ENCRYPTION_KEY, "base64url");

export const encryptSecret = (plaintext: string, associatedData: string): EncryptedEnvelope => {
  const environment = getGoogleCalendarEnvironment();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  cipher.setAAD(Buffer.from(associatedData, "utf8"));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return {
    algorithm: "A256GCM",
    ciphertext: ciphertext.toString("base64url"),
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
    version: environment.GOOGLE_TOKEN_ENCRYPTION_KEY_VERSION,
  };
};

export const decryptSecret = (input: unknown, associatedData: string): string => {
  const envelope = encryptedEnvelopeSchema.parse(input);
  const environment = getGoogleCalendarEnvironment();
  if (envelope.version !== environment.GOOGLE_TOKEN_ENCRYPTION_KEY_VERSION)
    throw new Error("TOKEN_KEY_VERSION_UNAVAILABLE");
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      getKey(),
      Buffer.from(envelope.iv, "base64url"),
    );
    decipher.setAAD(Buffer.from(associatedData, "utf8"));
    decipher.setAuthTag(Buffer.from(envelope.tag, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(envelope.ciphertext, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new Error("TOKEN_DECRYPTION_FAILED");
  }
};
