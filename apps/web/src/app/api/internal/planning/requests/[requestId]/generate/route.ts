import { NextResponse } from "next/server";

import { verifyNotificationWorkflowRequest } from "@/lib/notifications/auth";
import { generateStudyPlanRequest } from "@/lib/planning/service";

export async function POST(request: Request, context: { params: Promise<{ requestId: string }> }) {
  try {
    const { requestId } = await context.params;
    const auth = await verifyNotificationWorkflowRequest({
      authorization: request.headers.get("authorization"),
      requestId: request.headers.get("x-request-id"),
      subject: requestId,
      workflow: "planning.generate",
    });
    return NextResponse.json(await generateStudyPlanRequest(requestId, auth.workerId));
  } catch {
    return NextResponse.json({ error: "STUDY_PLAN_GENERATION_REJECTED" }, { status: 400 });
  }
}
