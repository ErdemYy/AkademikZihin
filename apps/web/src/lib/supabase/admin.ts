import "server-only";

import { loadSupabaseAdminEnvironment } from "@akademikzihin/validation";
import { createClient } from "@supabase/supabase-js";

import type { Database } from "./types";

export const createAdminClient = () => {
  const environment = loadSupabaseAdminEnvironment(process.env);
  return createClient<Database>(environment.SUPABASE_URL, environment.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
};
