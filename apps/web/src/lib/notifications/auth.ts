import "server-only";

import { jwtVerify } from "jose";

import { getNotificationEnvironment } from "./env";

export type NotificationWorkflow =
  "notification.daily" | "notification.dispatch" | "notification.evening" | "planning.generate";

export const verifyNotificationWorkflowRequest = async (input: {
  authorization: string | null;
  requestId: string | null;
  subject: string;
  workflow: NotificationWorkflow;
}): Promise<{ requestId: string; workerId: string }> => {
  if (!input.authorization?.startsWith("Bearer ") || !input.requestId)
    throw new Error("NOTIFICATION_GATEWAY_AUTH_REQUIRED");
  const environment = getNotificationEnvironment();
  const { payload } = await jwtVerify(
    input.authorization.slice("Bearer ".length),
    Buffer.from(environment.N8N_NOTIFICATION_GATEWAY_JWT_SECRET, "utf8"),
    {
      algorithms: ["HS256"],
      audience: environment.N8N_NOTIFICATION_GATEWAY_JWT_AUDIENCE,
      issuer: environment.N8N_NOTIFICATION_GATEWAY_JWT_ISSUER,
      requiredClaims: ["exp", "iat", "jti", "sub", "workflow"],
    },
  );
  if (
    typeof payload.iat !== "number" ||
    typeof payload.exp !== "number" ||
    payload.exp - payload.iat < 1 ||
    payload.exp - payload.iat > environment.N8N_NOTIFICATION_GATEWAY_JWT_TTL_SECONDS ||
    payload.jti !== input.requestId ||
    payload.sub !== input.subject ||
    payload.workflow !== input.workflow
  )
    throw new Error("NOTIFICATION_GATEWAY_CLAIM_MISMATCH");
  return {
    requestId: input.requestId,
    workerId: `${input.workflow}:${input.requestId}`.slice(0, 100),
  };
};
