import { NextResponse } from "next/server";

import { verifyNotificationWorkflowRequest } from "@/lib/notifications/auth";
import { dispatchNotificationBatch } from "@/lib/notifications/dispatcher";

export async function POST(request: Request) {
  try {
    const requestId = request.headers.get("x-request-id");
    const auth = await verifyNotificationWorkflowRequest({
      authorization: request.headers.get("authorization"),
      requestId,
      subject: "batch",
      workflow: "notification.dispatch",
    });
    const body = (await request.json().catch(() => ({}))) as { batchSize?: number };
    const batchSize = Math.max(1, Math.min(100, body.batchSize ?? 20));
    const results = await dispatchNotificationBatch(auth.workerId, batchSize);
    return NextResponse.json({ claimed: results.length, results });
  } catch {
    return NextResponse.json({ error: "NOTIFICATION_DISPATCH_REJECTED" }, { status: 401 });
  }
}
