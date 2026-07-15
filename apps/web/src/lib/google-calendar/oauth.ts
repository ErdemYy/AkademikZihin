import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { z } from "zod";

import { getGoogleCalendarEnvironment } from "./env";
import { GoogleCalendarError, mapGoogleStatus } from "./errors";

export const REQUIRED_GOOGLE_SCOPE = "https://www.googleapis.com/auth/calendar.app.created";
export const AVAILABILITY_GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
  "https://www.googleapis.com/auth/calendar.freebusy",
] as const;

export const createOAuthState = (): string => randomBytes(32).toString("base64url");
export const hashOAuthState = (state: string): string =>
  createHash("sha256").update(state, "utf8").digest("hex");
export const createPkceVerifier = (): string => randomBytes(64).toString("base64url");
export const createPkceChallenge = (verifier: string): string =>
  createHash("sha256").update(verifier, "ascii").digest("base64url");

const redirectPrefixes = ["/settings/integrations", "/assignments", "/exams", "/schedule"];
export const safeIntegrationRedirect = (value: string | null | undefined): string => {
  if (!value) return "/settings/integrations";
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\"))
    return "/settings/integrations";
  try {
    const url = new URL(value, "https://akademikzihin.invalid");
    return redirectPrefixes.some(
      (prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`),
    )
      ? `${url.pathname}${url.search}`
      : "/settings/integrations";
  } catch {
    return "/settings/integrations";
  }
};

export const buildAuthorizationUrl = (input: {
  challenge: string;
  firstConnection: boolean;
  purpose?: "availability" | "base";
  state: string;
}): URL => {
  const environment = getGoogleCalendarEnvironment();
  const url = new URL(environment.GOOGLE_CALENDAR_AUTH_URL);
  url.search = new URLSearchParams({
    access_type: "offline",
    client_id: environment.GOOGLE_CLIENT_ID,
    code_challenge: input.challenge,
    code_challenge_method: "S256",
    include_granted_scopes: "true",
    redirect_uri: environment.GOOGLE_OAUTH_REDIRECT_URI,
    response_type: "code",
    scope: [
      ...environment.GOOGLE_OAUTH_SCOPES,
      ...(input.purpose === "availability" ? environment.GOOGLE_OAUTH_AVAILABILITY_SCOPES : []),
    ].join(" "),
    state: input.state,
    ...(input.firstConnection || input.purpose === "availability" ? { prompt: "consent" } : {}),
  }).toString();
  return url;
};

const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().int().positive(),
  refresh_token: z.string().min(1).optional(),
  scope: z.string().min(1).optional(),
  token_type: z.string().min(1),
});
export type GoogleTokenResponse = z.infer<typeof tokenResponseSchema>;

const requestToken = async (
  body: URLSearchParams,
  fetchImplementation: typeof fetch,
): Promise<GoogleTokenResponse> => {
  const environment = getGoogleCalendarEnvironment();
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    environment.GOOGLE_CALENDAR_REQUEST_TIMEOUT_MS,
  );
  try {
    const response = await fetchImplementation(environment.GOOGLE_CALENDAR_TOKEN_URL, {
      body,
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      method: "POST",
      signal: controller.signal,
    });
    const value: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const providerCode = z.object({ error: z.string().optional() }).safeParse(value);
      throw mapGoogleStatus(
        response.status,
        providerCode.success ? providerCode.data.error : undefined,
      );
    }
    const parsed = tokenResponseSchema.safeParse(value);
    if (!parsed.success) throw new GoogleCalendarError("GOOGLE_INVALID_RESPONSE", false);
    return parsed.data;
  } catch (error) {
    if (error instanceof GoogleCalendarError) throw error;
    if (controller.signal.aborted) throw new GoogleCalendarError("GOOGLE_TIMEOUT", true);
    throw new GoogleCalendarError("GOOGLE_UNAVAILABLE", true);
  } finally {
    clearTimeout(timeout);
  }
};

export const exchangeAuthorizationCode = (
  code: string,
  verifier: string,
  fetchImplementation: typeof fetch = fetch,
): Promise<GoogleTokenResponse> => {
  const environment = getGoogleCalendarEnvironment();
  return requestToken(
    new URLSearchParams({
      client_id: environment.GOOGLE_CLIENT_ID,
      client_secret: environment.GOOGLE_CLIENT_SECRET,
      code,
      code_verifier: verifier,
      grant_type: "authorization_code",
      redirect_uri: environment.GOOGLE_OAUTH_REDIRECT_URI,
    }),
    fetchImplementation,
  );
};

export const refreshGoogleAccessToken = (
  refreshToken: string,
  fetchImplementation: typeof fetch = fetch,
): Promise<GoogleTokenResponse> => {
  const environment = getGoogleCalendarEnvironment();
  return requestToken(
    new URLSearchParams({
      client_id: environment.GOOGLE_CLIENT_ID,
      client_secret: environment.GOOGLE_CLIENT_SECRET,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
    fetchImplementation,
  );
};

export const parseGrantedScopes = (scope: string): string[] =>
  [...new Set(scope.split(/\s+/u).filter(Boolean))].sort();
export const hasRequiredScope = (scopes: readonly string[]): boolean =>
  scopes.includes(REQUIRED_GOOGLE_SCOPE);
export const hasAvailabilityScopes = (scopes: readonly string[]): boolean =>
  AVAILABILITY_GOOGLE_SCOPES.every((scope) => scopes.includes(scope));
