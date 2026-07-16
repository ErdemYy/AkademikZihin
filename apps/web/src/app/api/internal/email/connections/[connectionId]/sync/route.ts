import { NextResponse } from "next/server";

import { verifyEmailWorkflowRequest } from "@/lib/email/auth";
import { synchronizeEmailConnection } from "@/lib/email/service";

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
    return NextResponse.json({ ok: true, ...(await synchronizeEmailConnection(connectionId)) });
  } catch {
    return NextResponse.json(
      { error: { code: "EMAIL_SYNC_REJECTED" }, ok: false },
      { status: 401 },
    );
  }
}
