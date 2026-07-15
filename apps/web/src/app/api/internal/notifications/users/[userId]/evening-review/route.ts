import { NextResponse } from "next/server";

import { verifyNotificationWorkflowRequest } from "@/lib/notifications/auth";
import { createEveningReview } from "@/lib/notifications/summaries";

export async function POST(request: Request, context: { params: Promise<{ userId: string }> }) {
  try {
    const { userId } = await context.params;
    await verifyNotificationWorkflowRequest({
      authorization: request.headers.get("authorization"),
      requestId: request.headers.get("x-request-id"),
      subject: userId,
      workflow: "notification.evening",
    });
    return NextResponse.json(await createEveningReview(userId));
  } catch {
    return NextResponse.json({ error: "EVENING_REVIEW_REJECTED" }, { status: 401 });
  }
}
