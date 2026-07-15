import "server-only";

import { randomUUID } from "node:crypto";

import type { AutomationPingPayload, AutomationRequest } from "@akademikzihin/shared-types";
import { automationIdempotencyKeySchema, automationRequestSchema } from "@akademikzihin/validation";

export interface CreatePingRequestInput {
  readonly locale: string;
  readonly logicalOperationId: string;
  readonly timezone: string;
  readonly userId: string;
}

export const createPingRequest = (
  input: CreatePingRequestInput,
  now = new Date(),
): AutomationRequest<AutomationPingPayload> => {
  const requestId = randomUUID();
  const idempotencyKey = automationIdempotencyKeySchema.parse(
    `integration.ping:${input.userId}:${input.logicalOperationId}`,
  );
  const request = {
    context: { locale: input.locale, source: "web" as const, timezone: input.timezone },
    correlationId: requestId,
    idempotencyKey,
    issuedAt: now.toISOString(),
    nonce: randomUUID(),
    operation: "integration.ping" as const,
    payload: { message: "AkademikZihin integration check" as const },
    requestId,
    schemaVersion: "1" as const,
    user: { id: input.userId },
  };

  return automationRequestSchema.parse(request);
};
