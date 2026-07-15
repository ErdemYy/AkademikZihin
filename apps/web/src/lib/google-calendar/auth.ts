import "server-only";

import { jwtVerify } from "jose";

import { getGoogleCalendarEnvironment } from "./env";

export const verifyCalendarGatewayRequest = async (input: {
  authorization: string | null;
  jobId: string;
  requestId: string | null;
}): Promise<{ requestId: string; workerId: string }> => {
  if (!input.authorization?.startsWith("Bearer ") || !input.requestId)
    throw new Error("CALENDAR_GATEWAY_AUTH_REQUIRED");
  const environment = getGoogleCalendarEnvironment();
  const { payload } = await jwtVerify(
    input.authorization.slice("Bearer ".length),
    Buffer.from(environment.N8N_CALENDAR_GATEWAY_JWT_SECRET, "utf8"),
    {
      algorithms: ["HS256"],
      audience: environment.N8N_CALENDAR_GATEWAY_JWT_AUDIENCE,
      issuer: environment.N8N_CALENDAR_GATEWAY_JWT_ISSUER,
      requiredClaims: ["exp", "iat", "jti", "sub", "workflow"],
    },
  );
  const issuedAt = payload.iat;
  const expiresAt = payload.exp;
  if (
    typeof issuedAt !== "number" ||
    typeof expiresAt !== "number" ||
    expiresAt - issuedAt < 1 ||
    expiresAt - issuedAt > environment.N8N_CALENDAR_GATEWAY_JWT_TTL_SECONDS ||
    payload.sub !== input.jobId ||
    payload.jti !== input.requestId ||
    payload.workflow !== "calendar.outbound"
  )
    throw new Error("CALENDAR_GATEWAY_CLAIM_MISMATCH");
  return { requestId: input.requestId, workerId: `wf10a:${input.requestId}`.slice(0, 100) };
};
