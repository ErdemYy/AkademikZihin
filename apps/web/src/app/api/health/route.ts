import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(
    {
      checkedAt: new Date().toISOString(),
      service: "akademikzihin-web",
      status: "ok",
      version: process.env.APP_VERSION ?? "development",
    },
    {
      headers: { "Cache-Control": "no-store" },
      status: 200,
    },
  );
}
