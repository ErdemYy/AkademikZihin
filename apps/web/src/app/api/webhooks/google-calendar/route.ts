import { NextResponse } from "next/server";

import { acceptCalendarPushNotification } from "@/lib/google-calendar/watch";

export async function POST(request: Request) {
  try {
    const result = await acceptCalendarPushNotification(request.headers);
    return new NextResponse(null, {
      headers: { "X-AkademikZihin-Duplicate": result.duplicate ? "true" : "false" },
      status: 204,
    });
  } catch {
    return NextResponse.json(
      { error: { code: "CALENDAR_WATCH_AUTH_FAILED" }, ok: false },
      { status: 401 },
    );
  }
}
