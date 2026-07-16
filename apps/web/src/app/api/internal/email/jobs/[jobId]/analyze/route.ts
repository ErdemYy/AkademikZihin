import { NextResponse } from "next/server";
import { z } from "zod";

import { verifyEmailWorkflowRequest } from "@/lib/email/auth";
import { analyzeEmailProcessingJob } from "@/lib/email/service";

export async function POST(
  request: Request,
  context: { readonly params: Promise<{ jobId: string }> },
) {
  const { jobId } = await context.params;
  try {
    const verified = await verifyEmailWorkflowRequest({
      authorization: request.headers.get("authorization"),
      requestId: request.headers.get("x-request-id"),
      subject: jobId,
      workflow: "email.analyze",
    });
    const body = z.object({ userId: z.string().uuid() }).parse(await request.json());
    return NextResponse.json({
      ok: true,
      ...(await analyzeEmailProcessingJob({
        jobId,
        userId: body.userId,
        worker: verified.worker,
      })),
    });
  } catch {
    return NextResponse.json(
      { error: { code: "EMAIL_ANALYSIS_REJECTED" }, ok: false },
      { status: 401 },
    );
  }
}
