import "server-only";

import { jwtVerify } from "jose";

import { getAcademicEmailEnvironment } from "./env";

export const verifyEmailWorkflowRequest = async (input: {
  authorization: string | null;
  requestId: string | null;
  subject: string;
  workflow: "email.analyze" | "email.sync";
}) => {
  if (!input.authorization?.startsWith("Bearer ") || !input.requestId)
    throw new Error("EMAIL_GATEWAY_AUTH_REQUIRED");
  const environment = getAcademicEmailEnvironment();
  const { payload } = await jwtVerify(
    input.authorization.slice(7),
    Buffer.from(environment.N8N_EMAIL_GATEWAY_JWT_SECRET),
    {
      algorithms: ["HS256"],
      audience: environment.N8N_EMAIL_GATEWAY_JWT_AUDIENCE,
      issuer: environment.N8N_EMAIL_GATEWAY_JWT_ISSUER,
      requiredClaims: ["exp", "iat", "jti", "sub", "workflow"],
    },
  );
  if (
    payload.jti !== input.requestId ||
    payload.sub !== input.subject ||
    payload.workflow !== input.workflow ||
    typeof payload.iat !== "number" ||
    typeof payload.exp !== "number" ||
    payload.exp - payload.iat > environment.N8N_EMAIL_GATEWAY_JWT_TTL_SECONDS
  )
    throw new Error("EMAIL_GATEWAY_CLAIM_MISMATCH");
  return {
    requestId: input.requestId,
    worker: `${input.workflow}:${input.requestId}`.slice(0, 100),
  };
};
