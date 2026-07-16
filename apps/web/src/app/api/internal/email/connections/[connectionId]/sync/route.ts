import { NextResponse } from "next/server";

import { verifyEmailWorkflowRequest } from "@/lib/email/auth";
import { synchronizeEmailConnection } from "@/lib/email/service";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export async function POST(
  request: Request,
  context: { readonly params: Promise<{ connectionId: string }> },
) {
  const { connectionId } = await context.params;
  try {
    await verifyEmailWorkflowRequest({
      authorization: request.headers.get("authorization"),
      requestId: request.headers.get("x-request-id"),
      subject: connectionId,
      workflow: "email.sync",
    });
    await enforceRateLimit({
      failMode: "closed",
      limit: 4,
      request,
      scope: "email.sync",
      userId: connectionId,
      windowSeconds: 60,
    });
    return NextResponse.json({ ok: true, ...(await synchronizeEmailConnection(connectionId)) });
  } catch {
    return NextResponse.json(
      { error: { code: "EMAIL_SYNC_REJECTED" }, ok: false },
      { status: 401 },
    );
  }
}
