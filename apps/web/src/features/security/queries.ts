import "server-only";

import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export async function getSecuritySettings() {
  const user = await requireAuthenticatedUser();
  const supabase = await createClient();
  const [events, exports, deletions, calendar, email, telegram] = await Promise.all([
    supabase
      .from("security_events")
      .select("id,event_type,severity,source,created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("data_export_requests")
      .select("id,status,requested_at,expires_at")
      .eq("user_id", user.id)
      .order("requested_at", { ascending: false })
      .limit(5),
    supabase
      .from("account_deletion_requests")
      .select("id,status,requested_at,scheduled_for")
      .eq("user_id", user.id)
      .order("requested_at", { ascending: false })
      .limit(1),
    supabase
      .from("calendar_connections")
      .select("id,status,calendar_name,created_at")
      .eq("user_id", user.id)
      .neq("status", "revoked"),
    supabase
      .from("email_connections")
      .select("id,status,provider,account_email,created_at")
      .eq("user_id", user.id)
      .neq("status", "revoked"),
    supabase
      .from("telegram_connections")
      .select("id,status,telegram_username,created_at")
      .eq("user_id", user.id)
      .neq("status", "revoked")
      .maybeSingle(),
  ]);
  const error = [events, exports, deletions, calendar, email, telegram].find(
    (result) => result.error,
  )?.error;
  if (error) throw error;
  return {
    calendar: calendar.data ?? [],
    deletion: deletions.data?.[0] ?? null,
    email: email.data ?? [],
    events: events.data ?? [],
    exports: exports.data ?? [],
    telegram: telegram.data,
    user,
  };
}
