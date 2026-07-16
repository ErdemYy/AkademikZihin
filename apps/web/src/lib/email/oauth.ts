import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { z } from "zod";

import { getAcademicEmailEnvironment } from "./env";

export const createEmailOAuthState = () => randomBytes(32).toString("base64url");
export const hashEmailOAuthState = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const createEmailPkceVerifier = () => randomBytes(64).toString("base64url");
export const createEmailPkceChallenge = (value: string) =>
  createHash("sha256").update(value, "ascii").digest("base64url");

export const safeEmailRedirect = (value: string | null): string =>
  value?.startsWith("/email") && !value.startsWith("//") && !value.includes("\\")
    ? value
    : "/email/connections";

export const buildGmailAuthorizationUrl = (input: { challenge: string; state: string }): URL => {
  const environment = getAcademicEmailEnvironment();
  const url = new URL(environment.EMAIL_GOOGLE_AUTH_URL);
  url.search = new URLSearchParams({
    access_type: "offline",
    client_id: environment.EMAIL_GOOGLE_CLIENT_ID,
    code_challenge: input.challenge,
    code_challenge_method: "S256",
    prompt: "consent",
    redirect_uri: environment.EMAIL_GOOGLE_OAUTH_REDIRECT_URI,
    response_type: "code",
    scope: environment.EMAIL_GOOGLE_OAUTH_SCOPES.join(" "),
    state: input.state,
  }).toString();
  return url;
};

const tokenSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().int().positive(),
  refresh_token: z.string().min(1).optional(),
  scope: z.string().optional(),
  token_type: z.string(),
});
export type EmailGoogleTokens = z.infer<typeof tokenSchema>;

export const exchangeGmailAuthorizationCode = async (
  code: string,
  verifier: string,
  fetchImplementation: typeof fetch = fetch,
) => {
  const environment = getAcademicEmailEnvironment();
  const response = await fetchImplementation(environment.EMAIL_GOOGLE_TOKEN_URL, {
    body: new URLSearchParams({
      client_id: environment.EMAIL_GOOGLE_CLIENT_ID,
      client_secret: environment.EMAIL_GOOGLE_CLIENT_SECRET,
      code,
      code_verifier: verifier,
      grant_type: "authorization_code",
      redirect_uri: environment.EMAIL_GOOGLE_OAUTH_REDIRECT_URI,
    }),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    method: "POST",
  });
  if (!response.ok) throw new Error("EMAIL_OAUTH_EXCHANGE_FAILED");
  return tokenSchema.parse(await response.json());
};

export const refreshGmailAuthorization = async (
  refreshToken: string,
  fetchImplementation: typeof fetch = fetch,
) => {
  const environment = getAcademicEmailEnvironment();
  const response = await fetchImplementation(environment.EMAIL_GOOGLE_TOKEN_URL, {
    body: new URLSearchParams({
      client_id: environment.EMAIL_GOOGLE_CLIENT_ID,
      client_secret: environment.EMAIL_GOOGLE_CLIENT_SECRET,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    method: "POST",
  });
  if (!response.ok) throw new Error("EMAIL_REAUTHORIZATION_REQUIRED");
  const tokens = tokenSchema.parse(await response.json());
  return { ...tokens, refresh_token: tokens.refresh_token ?? refreshToken };
};
