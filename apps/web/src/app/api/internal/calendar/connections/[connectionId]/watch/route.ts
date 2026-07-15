import { NextResponse } from "next/server";

import { verifyCalendarWorkflowRequest } from "@/lib/google-calendar/auth";
import { manageCalendarWatchChannel } from "@/lib/google-calendar/watch";

export async function POST(
  request: Request,
  context: { readonly params: Promise<{ connectionId: string }> },
) {
  const { connectionId } = await context.params;
  try {
    const verified = await verifyCalendarWorkflowRequest({
      authorization: request.headers.get("authorization"),
      requestId: request.headers.get("x-request-id"),
      subject: connectionId,
      workflow: "calendar.watch",
    });
    const result = await manageCalendarWatchChannel({
      connectionId,
      requestId: verified.requestId,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch {
    return NextResponse.json(
      { error: { code: "CALENDAR_WATCH_RENEW_FAILED" }, ok: false },
      { status: 401 },
    );
  }
}
