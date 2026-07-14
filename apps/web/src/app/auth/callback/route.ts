import { type NextRequest, NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

const safeNextPath = (value: string | null): string =>
  value?.startsWith("/") && !value.startsWith("//") ? value : "/";

export const GET = async (request: NextRequest) => {
  const code = request.nextUrl.searchParams.get("code");
  const destination = safeNextPath(request.nextUrl.searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(new URL(destination, request.url));
    }
  }

  return NextResponse.redirect(new URL("/?auth_error=callback", request.url));
};
