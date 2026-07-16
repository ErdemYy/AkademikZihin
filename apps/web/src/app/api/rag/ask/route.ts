import { NextResponse } from "next/server";

import { askSources } from "@/lib/rag/service";
import { enforceRateLimit, RateLimitError } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const authorization = request.headers.get("authorization");
    if (!authorization?.startsWith("Bearer ")) throw new Error("AUTH_REQUIRED");
    const admin = createAdminClient();
    const { data, error } = await admin.auth.getUser(authorization.slice("Bearer ".length));
    if (error || !data.user) throw new Error("AUTH_REQUIRED");
    await enforceRateLimit({
      failMode: "closed",
      limit: 30,
      request,
      scope: "rag.ask",
      userId: data.user.id,
      windowSeconds: 60,
    });
    const body = (await request.json()) as Record<string, unknown>;
    const result = await askSources({
      userId: data.user.id,
      question: String(body.question ?? ""),
      conversationId: typeof body.conversationId === "string" ? body.conversationId : undefined,
      courseId: typeof body.courseId === "string" ? body.courseId : undefined,
      documentIds: Array.isArray(body.documentIds) ? body.documentIds.map(String) : [],
      searchMethod:
        body.searchMethod === "semantic" || body.searchMethod === "keyword"
          ? body.searchMethod
          : "hybrid",
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof RateLimitError)
      return NextResponse.json(
        { error: "RATE_LIMIT_EXCEEDED" },
        { headers: { "Retry-After": String(error.retryAfterSeconds) }, status: 429 },
      );
    const code = error instanceof Error ? error.message : "RAG_REQUEST_FAILED";
    return NextResponse.json({ error: code }, { status: code === "AUTH_REQUIRED" ? 401 : 400 });
  }
}
