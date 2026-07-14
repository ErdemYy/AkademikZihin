import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { getSupabaseServerEnvironment } from "./env";
import type { Database } from "./types";

export const createClient = async () => {
  const cookieStore = await cookies();
  const environment = getSupabaseServerEnvironment();

  return createServerClient<Database>(environment.SUPABASE_URL, environment.SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, options, value }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Components cannot write cookies; proxy.ts performs token refreshes.
        }
      },
    },
  });
};
