import "server-only";

import { safeGoogleCalendarLink } from "@/lib/google-calendar";
import { createClient } from "@/lib/supabase/server";

export type CalendarSyncDisplayStatus =
  "conflict" | "failed" | "no_connection" | "not_eligible" | "pending" | "synced";

export interface CalendarSyncState {
  readonly htmlLink: string | null;
  readonly status: CalendarSyncDisplayStatus;
}

export async function listCalendarSyncStates(
  entityType: "assignment" | "course_schedule" | "exam",
  entityIds: readonly string[],
  ineligibleIds: ReadonlySet<string> = new Set(),
): Promise<ReadonlyMap<string, CalendarSyncState>> {
  const result = new Map<string, CalendarSyncState>();
  if (entityIds.length === 0) return result;
  const supabase = await createClient();
  const [{ data: connection }, { data: events }, { data: jobs }] = await Promise.all([
    supabase
      .from("calendar_connections")
      .select("id")
      .eq("status", "active")
      .limit(1)
      .maybeSingle(),
    supabase
      .from("calendar_events")
      .select("entity_id, sync_status, provider_html_link")
      .eq("entity_type", entityType)
      .in("entity_id", [...entityIds]),
    supabase
      .from("calendar_sync_jobs")
      .select("entity_id, status, created_at")
      .eq("entity_type", entityType)
      .in("entity_id", [...entityIds])
      .order("created_at", { ascending: false }),
  ]);
  const eventByEntity = new Map((events ?? []).map((event) => [event.entity_id, event]));
  const jobByEntity = new Map<string, NonNullable<typeof jobs>[number]>();
  for (const job of jobs ?? [])
    if (!jobByEntity.has(job.entity_id)) jobByEntity.set(job.entity_id, job);
  for (const id of entityIds) {
    if (ineligibleIds.has(id)) {
      result.set(id, { htmlLink: null, status: "not_eligible" });
      continue;
    }
    if (!connection) {
      result.set(id, { htmlLink: null, status: "no_connection" });
      continue;
    }
    const event = eventByEntity.get(id);
    const job = jobByEntity.get(id);
    const htmlLink = safeGoogleCalendarLink(event?.provider_html_link ?? null);
    if (event?.sync_status === "conflict" || job?.status === "conflict")
      result.set(id, { htmlLink, status: "conflict" });
    else if (job && ["pending", "processing", "retry_wait"].includes(job.status))
      result.set(id, { htmlLink, status: "pending" });
    else if (event?.sync_status === "failed" || job?.status === "failed")
      result.set(id, { htmlLink, status: "failed" });
    else if (event?.sync_status === "synced") result.set(id, { htmlLink, status: "synced" });
    else result.set(id, { htmlLink: null, status: "pending" });
  }
  return result;
}
