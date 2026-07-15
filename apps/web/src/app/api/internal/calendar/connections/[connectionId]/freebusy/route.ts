import { NextResponse } from "next/server";

import { verifyCalendarWorkflowRequest } from "@/lib/google-calendar/auth";
import { refreshCalendarFreeBusy } from "@/lib/google-calendar/freebusy";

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
      workflow: "calendar.freebusy",
    });
    const result = await refreshCalendarFreeBusy({
      connectionId,
      requestId: verified.requestId,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const code =
      error instanceof Error && error.message === "CALENDAR_FREEBUSY_SCOPE_REQUIRED"
        ? "CALENDAR_FREEBUSY_SCOPE_REQUIRED"
        : "CALENDAR_FREEBUSY_FAILED";
    return NextResponse.json(
      { error: { code }, ok: false },
      { status: code.endsWith("REQUIRED") ? 403 : 401 },
    );
  }
}
