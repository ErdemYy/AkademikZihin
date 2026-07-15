import "server-only";

import type {
  AutomationPingPayload,
  AutomationRequest,
  AutomationSuccessResponse,
} from "@akademikzihin/shared-types";
import { automationResponseSchema } from "@akademikzihin/validation";

import { getAutomationEnvironment } from "./env";
import { AutomationClientError, mapAutomationHttpStatus } from "./errors";
import { createAutomationJwt } from "./jwt";

const PING_WEBHOOK_PATH = "/akademikzihin/v1/integration/ping";

export const sendPingRequest = async (
  request: AutomationRequest<AutomationPingPayload>,
  fetchImplementation: typeof fetch = fetch,
): Promise<AutomationSuccessResponse<{ pong: true; receivedAt: string }>> => {
  const environment = getAutomationEnvironment();
  const body = JSON.stringify(request);
  if (Buffer.byteLength(body, "utf8") > environment.N8N_MAX_PAYLOAD_BYTES) {
    throw new AutomationClientError("AUTOMATION_INVALID_REQUEST", false, request.requestId);
  }

  const jwt = await createAutomationJwt({
    operation: request.operation,
    requestId: request.requestId,
    schemaVersion: request.schemaVersion,
    userId: request.user.id,
  });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), environment.N8N_REQUEST_TIMEOUT_MS);

  try {
    const url = new URL(
      `${environment.N8N_WEBHOOK_PATH_PREFIX}${PING_WEBHOOK_PATH}`,
      environment.N8N_INTERNAL_BASE_URL,
    );
    const response = await fetchImplementation(url, {
      body,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${jwt}`,
        "Content-Type": "application/json",
        "X-Correlation-Id": request.correlationId,
        "X-Idempotency-Key": request.idempotencyKey,
        "X-Request-Id": request.requestId,
      },
      method: "POST",
      signal: controller.signal,
    });

    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new AutomationClientError("AUTOMATION_RESPONSE_INVALID", false, request.requestId);
    }

    const parsed = automationResponseSchema.safeParse(data);
    if (!parsed.success) {
      throw new AutomationClientError("AUTOMATION_RESPONSE_INVALID", false, request.requestId);
    }
    if (!response.ok || !parsed.data.ok) {
      const code = parsed.data.ok
        ? mapAutomationHttpStatus(response.status)
        : parsed.data.error.code;
      throw new AutomationClientError(
        code,
        !parsed.data.ok && parsed.data.error.retryable,
        request.requestId,
      );
    }
    if (
      parsed.data.requestId !== request.requestId ||
      parsed.data.correlationId !== request.correlationId ||
      parsed.data.operation !== request.operation
    ) {
      throw new AutomationClientError("AUTOMATION_RESPONSE_INVALID", false, request.requestId);
    }

    return parsed.data;
  } catch (error) {
    if (error instanceof AutomationClientError) throw error;
    if (controller.signal.aborted) {
      throw new AutomationClientError("AUTOMATION_TIMEOUT", true, request.requestId);
    }
    throw new AutomationClientError("AUTOMATION_UNAVAILABLE", true, request.requestId);
  } finally {
    clearTimeout(timeout);
  }
};
