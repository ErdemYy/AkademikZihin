import { NextResponse } from "next/server";
import { z } from "zod";

import { decryptEmailSecret } from "@/lib/email/encryption";
import {
  exchangeGmailAuthorizationCode,
  hashEmailOAuthState,
  safeEmailRedirect,
} from "@/lib/email/oauth";
import { GmailEmailProvider } from "@/lib/email/providers";
import { saveEmailTokens } from "@/lib/email/vault";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/supabase/auth";

const stateSchema = z.object({
  codeVerifierEncrypted: z.unknown(),
  redirectPath: z.string(),
});

const resultRedirect = (requestUrl: string, path: string, result: string) => {
  const target = new URL(safeEmailRedirect(path), requestUrl);
  target.searchParams.set("email", result);
  return NextResponse.redirect(target);
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const user = await getCurrentUser();
  if (!user) return resultRedirect(request.url, "/email/connections", "auth_required");
  if (url.searchParams.has("error"))
    return resultRedirect(request.url, "/email/connections", "authorization_denied");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return resultRedirect(request.url, "/email/connections", "invalid_callback");

  const admin = createAdminClient();
  let connectionId: string | null = null;
  let redirectPath = "/email/connections";
  try {
    const stateHash = hashEmailOAuthState(state);
    const { data, error } = await admin.rpc("consume_email_oauth_state", {
      p_state_hash: stateHash,
      p_user_id: user.id,
    });
    if (error || !data) throw new Error("EMAIL_OAUTH_STATE_INVALID");
    const stored = stateSchema.parse(data);
    redirectPath = safeEmailRedirect(stored.redirectPath);
    const verifier = decryptEmailSecret(
      stored.codeVerifierEncrypted,
      `email-oauth:${user.id}:${stateHash}`,
    );
    const tokens = await exchangeGmailAuthorizationCode(code, verifier);
    const scopes = (tokens.scope ?? "").split(/\s+/u).filter(Boolean);
    if (!scopes.includes("https://www.googleapis.com/auth/gmail.readonly"))
      throw new Error("EMAIL_SCOPE_MISSING");
    const provider = new GmailEmailProvider(tokens.access_token);
    const profile = await provider.connect();
    const { data: prepared, error: prepareError } = await admin.rpc("prepare_email_connection", {
      p_account_email: profile.accountEmail,
      p_granted_scopes: scopes,
      p_provider: "gmail",
      p_user_id: user.id,
    });
    if (prepareError || !prepared) throw new Error("EMAIL_CONNECTION_PREPARE_FAILED");
    connectionId = prepared;
    await saveEmailTokens({ connectionId, tokens, userId: user.id });
    const { error: activateError } = await admin.rpc("activate_email_connection", {
      p_account_email: profile.accountEmail,
      p_connection_id: connectionId,
      p_granted_scopes: scopes,
      p_verified_user_id: user.id,
    });
    if (activateError) throw activateError;
    return resultRedirect(request.url, redirectPath, "connected");
  } catch {
    if (connectionId) {
      await admin
        .from("email_connections")
        .update({ last_error_code: "EMAIL_CONNECTION_FAILED", status: "error" })
        .eq("id", connectionId)
        .eq("user_id", user.id);
    }
    return resultRedirect(request.url, redirectPath, "connection_failed");
  }
}
