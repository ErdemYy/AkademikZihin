import { NextResponse } from "next/server";

import { GoogleCalendarClient } from "@/lib/google-calendar/client";
import { decryptSecret } from "@/lib/google-calendar/encryption";
import { getGoogleCalendarEnvironment } from "@/lib/google-calendar/env";
import { GoogleCalendarError } from "@/lib/google-calendar/errors";
import {
  exchangeAuthorizationCode,
  hasAvailabilityScopes,
  hashOAuthState,
  hasRequiredScope,
  parseGrantedScopes,
  safeIntegrationRedirect,
} from "@/lib/google-calendar/oauth";
import { saveGoogleTokens } from "@/lib/google-calendar/token-vault";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/supabase/auth";

const redirectResult = (requestUrl: string, path: string, result: string) => {
  const target = new URL(safeIntegrationRedirect(path), requestUrl);
  target.searchParams.set("google", result);
  return NextResponse.redirect(target);
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const user = await getCurrentUser();
  if (!user) return redirectResult(request.url, "/settings/integrations", "auth_required");
  if (url.searchParams.has("error"))
    return redirectResult(request.url, "/settings/integrations", "authorization_denied");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state)
    return redirectResult(request.url, "/settings/integrations", "invalid_callback");

  const admin = createAdminClient();
  let connectionId: string | null = null;
  let redirectPath = "/settings/integrations";
  try {
    const stateHash = hashOAuthState(state);
    const { data: storedState, error: stateError } = await admin.rpc(
      "consume_calendar_oauth_state",
      { p_state_hash: stateHash, p_user_id: user.id },
    );
    if (stateError || !storedState) throw new Error("OAUTH_STATE_INVALID");
    redirectPath = safeIntegrationRedirect(storedState.redirect_path);
    const verifier = decryptSecret(
      storedState.code_verifier_encrypted,
      `oauth:${user.id}:${stateHash}`,
    );
    const tokens = await exchangeAuthorizationCode(code, verifier);
    const scopes = parseGrantedScopes(tokens.scope ?? "");
    if (!hasRequiredScope(scopes)) throw new Error("GOOGLE_CALENDAR_SCOPE_MISSING");
    if (storedState.purpose === "availability" && !hasAvailabilityScopes(scopes)) {
      return redirectResult(request.url, redirectPath, "availability_denied");
    }
    const { data: prepared, error: prepareError } = await admin.rpc(
      "prepare_google_calendar_connection",
      { p_user_id: user.id },
    );
    if (prepareError || !prepared) throw new Error("CALENDAR_CONNECTION_PREPARE_FAILED");
    connectionId = prepared;
    await saveGoogleTokens({ connectionId, tokens, userId: user.id });
    const { data: existingConnection, error: connectionError } = await admin
      .from("calendar_connections")
      .select("calendar_id")
      .eq("id", connectionId)
      .eq("user_id", user.id)
      .single();
    if (connectionError) throw new Error("CALENDAR_CONNECTION_LOOKUP_FAILED");
    const calendarClient = new GoogleCalendarClient(tokens.access_token);
    let calendar;
    if (existingConnection.calendar_id) {
      try {
        calendar = await calendarClient.getCalendar(existingConnection.calendar_id);
      } catch (error) {
        if (!(error instanceof GoogleCalendarError) || error.code !== "GOOGLE_EVENT_NOT_FOUND") {
          throw error;
        }
        calendar = await calendarClient.createCalendar();
      }
    } else {
      calendar = await calendarClient.createCalendar();
    }
    const environment = getGoogleCalendarEnvironment();
    const { error: activateError } = await admin.rpc("activate_google_calendar_connection", {
      p_calendar_id: calendar.id,
      p_calendar_name: calendar.summary,
      p_calendar_timezone: calendar.timeZone || environment.GOOGLE_CALENDAR_TIMEZONE,
      p_connection_id: connectionId,
      p_granted_scopes: scopes,
      p_user_id: user.id,
    });
    if (activateError) throw new Error("CALENDAR_CONNECTION_ACTIVATE_FAILED");
    return redirectResult(request.url, redirectPath, "connected");
  } catch {
    if (connectionId) {
      await admin
        .from("calendar_connections")
        .update({
          last_sync_error_at: new Date().toISOString(),
          last_sync_error_code: "GOOGLE_CONNECTION_FAILED",
          status: "error",
        })
        .eq("id", connectionId)
        .eq("user_id", user.id);
    }
    return redirectResult(request.url, redirectPath, "connection_failed");
  }
}
