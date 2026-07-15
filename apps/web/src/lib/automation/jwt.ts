import "server-only";

import { SignJWT } from "jose";

import { getAutomationEnvironment } from "./env";

export interface AutomationJwtInput {
  readonly operation: "integration.ping";
  readonly requestId: string;
  readonly schemaVersion: "1";
  readonly userId: string;
}

export const createAutomationJwt = async (
  input: AutomationJwtInput,
  now = new Date(),
): Promise<string> => {
  const environment = getAutomationEnvironment();
  const issuedAt = Math.floor(now.getTime() / 1000);

  return new SignJWT({
    schema_version: input.schemaVersion,
    workflow: input.operation,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(environment.N8N_WEBHOOK_JWT_ISSUER)
    .setAudience(environment.N8N_WEBHOOK_JWT_AUDIENCE)
    .setSubject(input.userId)
    .setJti(input.requestId)
    .setIssuedAt(issuedAt)
    .setNotBefore(issuedAt)
    .setExpirationTime(issuedAt + environment.N8N_WEBHOOK_JWT_TTL_SECONDS)
    .sign(Buffer.from(environment.N8N_WEBHOOK_JWT_SECRET, "utf8"));
};
