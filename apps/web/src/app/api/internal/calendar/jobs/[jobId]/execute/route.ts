import { NextResponse } from "next/server";

import { verifyCalendarGatewayRequest } from "@/lib/google-calendar/auth";
import { executeCalendarJob } from "@/lib/google-calendar/gateway";

export async function POST(
  request: Request,
  context: { readonly params: Promise<{ jobId: string }> },
) {
  const { jobId } = await context.params;
  try {
    const verified = await verifyCalendarGatewayRequest({
      authorization: request.headers.get("authorization"),
      jobId,
      requestId: request.headers.get("x-request-id"),
    });
    const result = await executeCalendarJob({
      jobId,
      requestId: verified.requestId,
      workerId: verified.workerId,
    });
    return NextResponse.json({ ok: true, ...result }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: { code: "CALENDAR_GATEWAY_REQUEST_REJECTED" }, ok: false },
      { status: 401 },
    );
  }
}
