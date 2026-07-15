import { NextResponse } from "next/server";

import { verifyCalendarWorkflowRequest } from "@/lib/google-calendar/auth";
import { executeCalendarInboundSync } from "@/lib/google-calendar/inbound";

export async function POST(
  request: Request,
  context: { readonly params: Promise<{ connectionId: string }> },
) {
  const { connectionId } = await context.params;
  let verified;
  try {
    verified = await verifyCalendarWorkflowRequest({
      authorization: request.headers.get("authorization"),
      requestId: request.headers.get("x-request-id"),
      subject: connectionId,
      workflow: "calendar.inbound",
    });
  } catch {
    return NextResponse.json(
      { error: { code: "CALENDAR_GATEWAY_REQUEST_REJECTED" }, ok: false },
      { status: 401 },
    );
  }
  try {
    const body = (await request.json().catch(() => ({}))) as { forceFull?: unknown };
    const result = await executeCalendarInboundSync({
      connectionId,
      forceFull: body.forceFull === true,
      requestId: verified.requestId,
      workerId: verified.workerId,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const code =
      error instanceof Error && error.message.startsWith("CALENDAR_")
        ? error.message
        : "CALENDAR_SYNC_PARTIAL_FAILURE";
    return NextResponse.json({ error: { code }, ok: false }, { status: 500 });
  }
}
