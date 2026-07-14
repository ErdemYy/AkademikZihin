import { createBrowserClient } from "@supabase/ssr";

import { getSupabaseWebEnvironment } from "./env";
import type { Database } from "./types";

export const createClient = () => {
  const environment = getSupabaseWebEnvironment();

  return createBrowserClient<Database>(
    environment.NEXT_PUBLIC_SUPABASE_URL,
    environment.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
};
