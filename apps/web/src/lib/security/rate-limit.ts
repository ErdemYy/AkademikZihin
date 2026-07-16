import "server-only";

import { createHash } from "node:crypto";

import { createAdminClient } from "../supabase/admin";
import { recordSecurityEvent } from "./events";

export class RateLimitError extends Error {
  constructor(public readonly retryAfterSeconds: number) {
    super("RATE_LIMIT_EXCEEDED");
  }
}

export type RateLimitFailMode = "closed" | "open";

export async function enforceRateLimit(input: {
  failMode: RateLimitFailMode;
  limit: number;
  request?: Request;
  scope: string;
  userId: string;
  windowSeconds: number;
}) {
  const ip = input.request?.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const keyHash = createHash("sha256").update(`${input.scope}:${input.userId}:${ip}`).digest("hex");
  try {
    const { data, error } = await createAdminClient().rpc("consume_rate_limit", {
      p_key_hash: keyHash,
      p_limit: input.limit,
      p_scope: input.scope,
      p_window_seconds: input.windowSeconds,
    });
    if (error) throw error;
    const result = data as {
      allowed: boolean;
      limit: number;
      remaining: number;
      retryAfterSeconds: number;
    };
    if (!result.allowed) {
      await recordSecurityEvent({
        eventType: "rate_limit_exceeded",
        metadata: { scope: input.scope },
        severity: "warning",
        source: "web-rate-limit",
        userId: input.userId,
        ...(input.request ? { request: input.request } : {}),
      }).catch(() => undefined);
      throw new RateLimitError(result.retryAfterSeconds);
    }
    return result;
  } catch (error) {
    if (error instanceof RateLimitError || input.failMode === "closed") throw error;
    return { allowed: true, limit: input.limit, remaining: 0, retryAfterSeconds: 0 };
  }
}
