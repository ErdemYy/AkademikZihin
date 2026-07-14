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
