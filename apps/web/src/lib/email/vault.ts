import "server-only";

import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin";

import { decryptEmailSecret, encryptEmailSecret } from "./encryption";
import { getAcademicEmailEnvironment } from "./env";
import { type EmailGoogleTokens, refreshGmailAuthorization } from "./oauth";

const storedSchema = z.object({
  connectionId: z.string().uuid(),
  expiresAt: z.string().nullable(),
  keyVersion: z.number(),
  secretEnvelope: z.unknown(),
  userId: z.string().uuid(),
});

const aad = (userId: string, connectionId: string) =>
  `academic-email:${userId}:${connectionId}:oauth`;

export const saveEmailTokens = async (input: {
  connectionId: string;
  tokens: EmailGoogleTokens;
  userId: string;
}) => {
  const environment = getAcademicEmailEnvironment();
  const { error } = await createAdminClient().rpc("save_email_connection_secret", {
    p_connection_id: input.connectionId,
    p_expires_at: new Date(Date.now() + input.tokens.expires_in * 1_000).toISOString(),
    p_key_version: environment.EMAIL_TOKEN_ENCRYPTION_KEY_VERSION,
    p_secret_envelope: encryptEmailSecret(
      JSON.stringify({
        accessToken: input.tokens.access_token,
        refreshToken: input.tokens.refresh_token ?? null,
      }),
      aad(input.userId, input.connectionId),
    ),
    p_verified_user_id: input.userId,
  });
  if (error) throw new Error("EMAIL_TOKEN_VAULT_WRITE_FAILED");
};

export const loadEmailAccessToken = async (
  connectionId: string,
  userId: string,
  fetchImplementation: typeof fetch = fetch,
) => {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("get_email_connection_secret", {
    p_connection_id: connectionId,
    p_verified_user_id: userId,
  });
  if (error || !data) throw new Error("EMAIL_TOKEN_VAULT_READ_FAILED");
  const stored = storedSchema.parse(data);
  const tokens = z
    .object({ accessToken: z.string().min(1), refreshToken: z.string().nullable() })
    .parse(
      JSON.parse(
        decryptEmailSecret(stored.secretEnvelope, aad(stored.userId, stored.connectionId)),
      ),
    );
  if (stored.expiresAt && Date.parse(stored.expiresAt) <= Date.now() + 60_000) {
    if (!tokens.refreshToken) {
      await admin
        .from("email_connections")
        .update({
          last_error_code: "EMAIL_REAUTHORIZATION_REQUIRED",
          status: "reauthorization_required",
        })
        .eq("id", connectionId)
        .eq("user_id", userId);
      throw new Error("EMAIL_REAUTHORIZATION_REQUIRED");
    }
    try {
      const refreshed = await refreshGmailAuthorization(tokens.refreshToken, fetchImplementation);
      await saveEmailTokens({ connectionId, tokens: refreshed, userId });
      return refreshed.access_token;
    } catch {
      await admin
        .from("email_connections")
        .update({
          last_error_code: "EMAIL_REAUTHORIZATION_REQUIRED",
          status: "reauthorization_required",
        })
        .eq("id", connectionId)
        .eq("user_id", userId);
      throw new Error("EMAIL_REAUTHORIZATION_REQUIRED");
    }
  }
  return tokens.accessToken;
};
