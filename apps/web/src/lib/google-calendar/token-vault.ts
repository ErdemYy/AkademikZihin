import "server-only";

import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin";

import { decryptSecret, encryptSecret } from "./encryption";
import { getGoogleCalendarEnvironment } from "./env";
import { GoogleCalendarError } from "./errors";
import { type GoogleTokenResponse, refreshGoogleAccessToken } from "./oauth";

const secretSchema = z.object({
  accessTokenEncrypted: z.unknown().nullable(),
  accessTokenExpiresAt: z.string().datetime({ offset: true }).nullable(),
  connectionId: z.string().uuid(),
  refreshTokenEncrypted: z.unknown(),
  tokenKeyVersion: z.number().int().positive(),
  userId: z.string().uuid(),
});

const aad = (userId: string, connectionId: string, token: "access" | "refresh") =>
  `calendar:${userId}:${connectionId}:${token}`;

export const saveGoogleTokens = async (input: {
  connectionId: string;
  tokens: GoogleTokenResponse;
  userId: string;
}): Promise<void> => {
  const environment = getGoogleCalendarEnvironment();
  const admin = createAdminClient();
  const { error } = await admin.rpc("save_google_calendar_secret", {
    p_access_token_encrypted: encryptSecret(
      input.tokens.access_token,
      aad(input.userId, input.connectionId, "access"),
    ),
    p_access_token_expires_at: new Date(Date.now() + input.tokens.expires_in * 1_000).toISOString(),
    p_connection_id: input.connectionId,
    p_refresh_token_encrypted: input.tokens.refresh_token
      ? encryptSecret(input.tokens.refresh_token, aad(input.userId, input.connectionId, "refresh"))
      : null,
    p_token_key_version: environment.GOOGLE_TOKEN_ENCRYPTION_KEY_VERSION,
    p_user_id: input.userId,
  });
  if (error) throw new Error("GOOGLE_TOKEN_VAULT_WRITE_FAILED");
};

const refreshLocks = new Map<string, Promise<string>>();

const loadAccessToken = async (
  connectionId: string,
  fetchImplementation: typeof fetch,
): Promise<string> => {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("get_google_calendar_secret", {
    p_connection_id: connectionId,
  });
  if (error) throw new Error("GOOGLE_TOKEN_VAULT_READ_FAILED");
  const secret = secretSchema.parse(data);
  const expiresAt = secret.accessTokenExpiresAt ? Date.parse(secret.accessTokenExpiresAt) : 0;
  if (secret.accessTokenEncrypted && expiresAt > Date.now() + 60_000) {
    return decryptSecret(
      secret.accessTokenEncrypted,
      aad(secret.userId, secret.connectionId, "access"),
    );
  }

  const refreshToken = decryptSecret(
    secret.refreshTokenEncrypted,
    aad(secret.userId, secret.connectionId, "refresh"),
  );
  const tokens = await refreshGoogleAccessToken(refreshToken, fetchImplementation);
  const environment = getGoogleCalendarEnvironment();
  const { error: updateError } = await admin.rpc("update_google_calendar_tokens", {
    p_access_token_encrypted: encryptSecret(
      tokens.access_token,
      aad(secret.userId, secret.connectionId, "access"),
    ),
    p_access_token_expires_at: new Date(Date.now() + tokens.expires_in * 1_000).toISOString(),
    p_connection_id: connectionId,
    p_refresh_token_encrypted: tokens.refresh_token
      ? encryptSecret(tokens.refresh_token, aad(secret.userId, secret.connectionId, "refresh"))
      : null,
    p_token_key_version: environment.GOOGLE_TOKEN_ENCRYPTION_KEY_VERSION,
  });
  if (updateError) throw new Error("GOOGLE_TOKEN_VAULT_WRITE_FAILED");
  return tokens.access_token;
};

export const getGoogleAccessToken = async (
  connectionId: string,
  fetchImplementation: typeof fetch = fetch,
): Promise<string> => {
  const existing = refreshLocks.get(connectionId);
  if (existing) return existing;
  const promise = loadAccessToken(connectionId, fetchImplementation).catch((error: unknown) => {
    if (error instanceof GoogleCalendarError) throw error;
    throw error;
  });
  refreshLocks.set(connectionId, promise);
  try {
    return await promise;
  } finally {
    refreshLocks.delete(connectionId);
  }
};
