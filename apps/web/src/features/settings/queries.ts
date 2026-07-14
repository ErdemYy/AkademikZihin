import "server-only";

import { mapSupabaseError } from "@/lib/errors";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export async function getSettings() {
  const user = await requireAuthenticatedUser();
  const supabase = await createClient();
  const [profileResult, preferenceResult] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase.from("notification_preferences").select("*").eq("user_id", user.id).maybeSingle(),
  ]);
  if (profileResult.error) throw mapSupabaseError(profileResult.error);
  if (preferenceResult.error) throw mapSupabaseError(preferenceResult.error);
  return { preferences: preferenceResult.data, profile: profileResult.data, user };
}
