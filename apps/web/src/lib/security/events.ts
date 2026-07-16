import "server-only";

import { createHash } from "node:crypto";

import type { Json } from "@akademikzihin/shared-types";

import { createAdminClient } from "@/lib/supabase/admin";

const digest = (value: string | null | undefined) =>
  value ? createHash("sha256").update(value).digest("hex") : null;

export async function recordSecurityEvent(input: {
  eventType:
    | "account_deletion_requested"
    | "account_export_requested"
    | "integration_revoked"
    | "login_failure"
    | "oauth_state_rejected"
    | "prompt_injection_detected"
    | "rate_limit_exceeded"
    | "session_revoked"
    | "suspicious_file_upload"
    | "webhook_auth_failed";
  metadata?: Record<string, string | number | boolean | null>;
  request?: Request;
  severity?: "critical" | "high" | "info" | "warning";
  source: string;
  userId?: string | null;
}) {
  const forwarded = input.request?.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const userAgent = input.request?.headers.get("user-agent");
  const requestId = input.request?.headers.get("x-request-id");
  const { error } = await createAdminClient().rpc("record_security_event", {
    p_event_type: input.eventType,
    p_ip_hash: digest(forwarded),
    p_metadata_json: (input.metadata ?? {}) as Json,
    p_request_id: requestId && /^[0-9a-f-]{36}$/i.test(requestId) ? requestId : null,
    p_severity: input.severity ?? "info",
    p_source: input.source,
    p_user_agent_hash: digest(userAgent),
    p_user_id: input.userId ?? null,
  } as never);
  if (error) throw error;
}
