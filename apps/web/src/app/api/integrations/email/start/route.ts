import { NextResponse } from "next/server";

import { encryptEmailSecret } from "@/lib/email/encryption";
import { getAcademicEmailEnvironment } from "@/lib/email/env";
import {
  buildGmailAuthorizationUrl,
  createEmailOAuthState,
  createEmailPkceChallenge,
  createEmailPkceVerifier,
  hashEmailOAuthState,
  safeEmailRedirect,
} from "@/lib/email/oauth";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/supabase/auth";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.redirect(new URL("/auth/login?next=/email/connections", request.url));
  try {
    await enforceRateLimit({
      failMode: "closed",
      limit: 5,
      request,
      scope: "oauth.email.start",
      userId: user.id,
      windowSeconds: 300,
    });
    const url = new URL(request.url);
    const redirectPath = safeEmailRedirect(url.searchParams.get("returnTo"));
    const state = createEmailOAuthState();
    const stateHash = hashEmailOAuthState(state);
    const verifier = createEmailPkceVerifier();
    const environment = getAcademicEmailEnvironment();
    const { error } = await createAdminClient().rpc("issue_email_oauth_state", {
      p_code_verifier_encrypted: encryptEmailSecret(
        verifier,
        `email-oauth:${user.id}:${stateHash}`,
      ),
      p_expires_at: new Date(
        Date.now() + environment.EMAIL_OAUTH_STATE_TTL_SECONDS * 1_000,
      ).toISOString(),
      p_redirect_path: redirectPath,
      p_state_hash: stateHash,
      p_user_id: user.id,
    });
    if (error) throw error;
    return NextResponse.redirect(
      buildGmailAuthorizationUrl({
        challenge: createEmailPkceChallenge(verifier),
        state,
      }),
    );
  } catch {
    return NextResponse.redirect(
      new URL("/email/connections?email=configuration_error", request.url),
    );
  }
}
