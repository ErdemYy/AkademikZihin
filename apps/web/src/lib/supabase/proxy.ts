import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

import { getSupabaseWebEnvironment } from "./env";
import type { Database } from "./types";

export const updateSession = async (request: NextRequest) => {
  let response = NextResponse.next({ request });
  const environment = getSupabaseWebEnvironment();
  const supabase = createServerClient<Database>(
    environment.NEXT_PUBLIC_SUPABASE_URL,
    environment.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, options, value }) => {
            response.cookies.set(name, value, options);
          });
          Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const isAuthenticated = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;
  const isProtected = [
    "/dashboard",
    "/courses",
    "/schedule",
    "/assignments",
    "/exams",
    "/study-plan",
    "/settings",
  ].some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
  const isGuestOnly = path === "/auth/login" || path === "/auth/register";

  const redirectWithSession = (target: URL) => {
    const redirectResponse = NextResponse.redirect(target);
    response.headers.forEach((value, key) => {
      if (key !== "location") redirectResponse.headers.set(key, value);
    });
    return redirectResponse;
  };

  if (isProtected && !isAuthenticated) {
    const target = request.nextUrl.clone();
    target.pathname = "/auth/login";
    target.search = "";
    target.searchParams.set("next", path);
    return redirectWithSession(target);
  }

  if (isGuestOnly && isAuthenticated) {
    const target = request.nextUrl.clone();
    target.pathname = "/dashboard";
    target.search = "";
    return redirectWithSession(target);
  }

  return response;
};
