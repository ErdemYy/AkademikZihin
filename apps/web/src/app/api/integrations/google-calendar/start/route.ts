import { NextResponse } from "next/server";

import { encryptSecret } from "@/lib/google-calendar/encryption";
import { getGoogleCalendarEnvironment } from "@/lib/google-calendar/env";
import {
  buildAuthorizationUrl,
  createOAuthState,
  createPkceChallenge,
  createPkceVerifier,
  hashOAuthState,
  safeIntegrationRedirect,
} from "@/lib/google-calendar/oauth";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { getCurrentUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.redirect(new URL("/auth/login?next=/settings/integrations", request.url));
  }
  try {
    await enforceRateLimit({
      failMode: "closed",
      limit: 5,
      request,
      scope: "oauth.google.start",
      userId: user.id,
      windowSeconds: 300,
    });
    const url = new URL(request.url);
    const purpose = url.searchParams.get("feature") === "availability" ? "availability" : "base";
    const redirectPath = safeIntegrationRedirect(url.searchParams.get("returnTo"));
    const state = createOAuthState();
    const stateHash = hashOAuthState(state);
    const verifier = createPkceVerifier();
    const environment = getGoogleCalendarEnvironment();
    const supabase = await createClient();
    const [{ data: connection, error: connectionError }, { error }] = await Promise.all([
      supabase
        .from("calendar_connections")
        .select("id,status")
        .in("status", ["active", "reauthorization_required", "error"])
        .limit(1)
        .maybeSingle(),
      supabase.rpc("issue_calendar_oauth_state_v2", {
        p_code_verifier_encrypted: encryptSecret(verifier, `oauth:${user.id}:${stateHash}`),
        p_expires_at: new Date(
          Date.now() + environment.GOOGLE_OAUTH_STATE_TTL_SECONDS * 1_000,
        ).toISOString(),
        p_redirect_path: redirectPath,
        p_purpose: purpose,
        p_state_hash: stateHash,
      }),
    ]);
    if (connectionError || error) throw connectionError ?? error;
    return NextResponse.redirect(
      buildAuthorizationUrl({
        challenge: createPkceChallenge(verifier),
        firstConnection: !connection || connection.status === "reauthorization_required",
        purpose,
        state,
      }),
    );
  } catch {
    return NextResponse.redirect(
      new URL("/settings/integrations?google=configuration_error", request.url),
    );
  }
}
