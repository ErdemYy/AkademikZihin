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

export type TelegramCommand =
  "start" | "yardim" | "bugun" | "dersler" | "odevler" | "sinavlar" | "plan" | "baglanti" | "iptal";

export interface TelegramActor {
  readonly chatId: string;
  readonly displayName: string;
  readonly isPrivateChat: boolean;
  readonly userId: string;
  readonly username: string | null;
}

export interface NormalizedTelegramUpdate {
  readonly actor: TelegramActor | null;
  readonly callbackData: string | null;
  readonly callbackQueryId: string | null;
  readonly command: TelegramCommand | null;
  readonly kind: "callback_query" | "message" | "unsupported";
  readonly messageId: string | null;
  readonly startParameter: string | null;
  readonly text: string | null;
  readonly updateId: string;
}

export type AcademicTaskKind = "assignment" | "exam" | "unknown";

export interface AcademicTaskDraft {
  readonly assignment: {
    readonly description: string | null;
    readonly dueAt: string | null;
    readonly priority: "high" | "low" | "medium" | "urgent";
  } | null;
  readonly confidence: number;
  readonly courseQuery: string | null;
  readonly exam: {
    readonly examAt: string | null;
    readonly examType:
      | "final"
      | "laboratory"
      | "makeup"
      | "midterm"
      | "other"
      | "presentation"
      | "project_evaluation"
      | "quiz";
    readonly location: string | null;
  } | null;
  readonly kind: AcademicTaskKind;
  readonly needsClarification: boolean;
  readonly reasoningCode:
    | "ambiguous_course"
    | "ambiguous_datetime"
    | "insufficient_information"
    | "not_academic_task"
    | "ok";
  readonly schemaVersion: "1";
  readonly title: string | null;
}

export interface TelegramConnectionSummary {
  readonly displayName: string | null;
  readonly linkedAt: string | null;
  readonly status: "active" | "pending" | "revoked";
  readonly username: string | null;
}
