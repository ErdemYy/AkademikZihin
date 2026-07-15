export type AppEnvironment = "development" | "production" | "test";

export type { Database, Json } from "./database.types.js";

export interface ApiSuccessResponse<TData> {
  readonly data: TData;
  readonly requestId?: string;
  readonly success: true;
}

export interface ApiErrorDetails {
  readonly field?: string;
  readonly reason?: string;
}

export interface ApiErrorResponse {
  readonly error: {
    readonly code: string;
    readonly details?: readonly ApiErrorDetails[];
    readonly message: string;
  };
  readonly requestId?: string;
  readonly success: false;
}

export interface HealthStatus {
  readonly checkedAt: string;
  readonly service: string;
  readonly status: "degraded" | "ok" | "unavailable";
  readonly version: string;
}

export type AutomationOperation = "integration.ping";

export interface AutomationRequest<TPayload extends object = Record<string, unknown>> {
  readonly context: {
    readonly locale: string;
    readonly source: "web";
    readonly timezone: string;
  };
  readonly correlationId: string;
  readonly idempotencyKey: string;
  readonly issuedAt: string;
  readonly nonce: string;
  readonly operation: AutomationOperation;
  readonly payload: TPayload;
  readonly requestId: string;
  readonly schemaVersion: "1";
  readonly user: { readonly id: string };
}

export interface AutomationPingPayload {
  readonly message: "AkademikZihin integration check";
}

export interface AutomationSuccessResponse<TData = Record<string, unknown>> {
  readonly correlationId: string;
  readonly data: TData;
  readonly duplicate: boolean;
  readonly executionId: string | null;
  readonly ok: true;
  readonly operation: AutomationOperation;
  readonly requestId: string;
  readonly schemaVersion: "1";
}

export type AutomationErrorCode =
  | "AUTOMATION_AUTH_FAILED"
  | "AUTOMATION_DATABASE_ERROR"
  | "AUTOMATION_DUPLICATE_REQUEST"
  | "AUTOMATION_EXECUTION_FAILED"
  | "AUTOMATION_INVALID_REQUEST"
  | "AUTOMATION_REPLAY_REJECTED"
  | "AUTOMATION_RESPONSE_INVALID"
  | "AUTOMATION_TIMEOUT"
  | "AUTOMATION_UNAVAILABLE"
  | "AUTOMATION_UNKNOWN_ERROR"
  | "AUTOMATION_UNSUPPORTED_SCHEMA";

export interface AutomationErrorResponse {
  readonly correlationId: string | null;
  readonly error: {
    readonly code: AutomationErrorCode;
    readonly message: string;
    readonly retryable: boolean;
  };
  readonly ok: false;
  readonly operation: AutomationOperation;
  readonly requestId: string | null;
  readonly schemaVersion: "1";
}

export type AutomationResponse<TData = Record<string, unknown>> =
  AutomationErrorResponse | AutomationSuccessResponse<TData>;

export type AutomationRequestStatus =
  "failed" | "processing" | "received" | "rejected" | "succeeded";

export type WorkflowLogStatus =
  "duplicate" | "failed" | "queued" | "rejected" | "running" | "succeeded";

export interface WorkflowLogSummary {
  readonly correlationId: string | null;
  readonly executionId: string | null;
  readonly requestId: string | null;
  readonly status: WorkflowLogStatus;
  readonly workflowName: string;
}
