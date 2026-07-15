import "server-only";

import { createHash } from "node:crypto";

import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin";

import { GoogleCalendarClient } from "./client";
import { getGoogleCalendarEnvironment } from "./env";
import { hasAvailabilityScopes } from "./oauth";
import { getGoogleAccessToken } from "./token-vault";

const uuidSchema = z.string().uuid();
const blockHash = (sourceId: string, start: string, end: string): string =>
  createHash("sha256").update(`${sourceId}:${start}:${end}`).digest("hex");

export async function refreshCalendarFreeBusy(input: {
  connectionId: string;
  fetchImplementation?: typeof fetch;
  requestId: string;
}): Promise<{ blockCount: number; requestId: string; sourceCount: number }> {
  const connectionId = uuidSchema.parse(input.connectionId);
  const admin = createAdminClient();
  const { data: connection, error } = await admin
    .from("calendar_connections")
    .select("id,user_id,status,granted_scopes")
    .eq("id", connectionId)
    .single();
  if (error || connection.status !== "active") throw new Error("CALENDAR_CONNECTION_NOT_ACTIVE");
  if (!hasAvailabilityScopes(connection.granted_scopes))
    throw new Error("CALENDAR_FREEBUSY_SCOPE_REQUIRED");
  const fetchImplementation = input.fetchImplementation ?? fetch;
  const accessToken = await getGoogleAccessToken(connection.id, fetchImplementation);
  const client = new GoogleCalendarClient(accessToken, fetchImplementation);
  const calendars = await client.listCalendars();
  for (const calendar of calendars) {
    const { error: upsertError } = await admin.from("calendar_busy_sources").upsert(
      {
        access_role: calendar.accessRole,
        calendar_connection_id: connection.id,
        display_name: calendar.summary.slice(0, 200),
        provider_calendar_id: calendar.id,
        user_id: connection.user_id,
      },
      { onConflict: "calendar_connection_id,provider_calendar_id" },
    );
    if (upsertError) throw new Error("CALENDAR_FREEBUSY_SOURCE_WRITE_FAILED");
  }
  const { data: sources, error: sourceError } = await admin
    .from("calendar_busy_sources")
    .select("id,provider_calendar_id")
    .eq("calendar_connection_id", connection.id)
    .eq("selected", true);
  if (sourceError) throw new Error("CALENDAR_FREEBUSY_SOURCE_READ_FAILED");
  if (!sources?.length) return { blockCount: 0, requestId: input.requestId, sourceCount: 0 };
  const environment = getGoogleCalendarEnvironment();
  const timeMin = new Date().toISOString();
  const timeMax = new Date(
    Date.now() + environment.GOOGLE_CALENDAR_BUSY_WINDOW_DAYS * 24 * 60 * 60 * 1_000,
  ).toISOString();
  const busy = await client.queryFreeBusy({
    calendarIds: sources.map((source) => source.provider_calendar_id),
    timeMax,
    timeMin,
    timeZone: environment.GOOGLE_CALENDAR_TIMEZONE,
  });
  const expiresAt = new Date(
    Date.now() + environment.GOOGLE_CALENDAR_BUSY_CACHE_TTL_MINUTES * 60_000,
  ).toISOString();
  let blockCount = 0;
  for (const source of sources) {
    const { error: deleteError } = await admin
      .from("calendar_busy_blocks")
      .delete()
      .eq("busy_source_id", source.id);
    if (deleteError) throw new Error("CALENDAR_FREEBUSY_CACHE_REPLACE_FAILED");
    const blocks = busy[source.provider_calendar_id]?.busy ?? [];
    if (blocks.length) {
      const { error: insertError } = await admin.from("calendar_busy_blocks").insert(
        blocks.map((block) => ({
          busy_source_id: source.id,
          cache_expires_at: expiresAt,
          ends_at: block.end,
          source_hash: blockHash(source.id, block.start, block.end),
          starts_at: block.start,
          user_id: connection.user_id,
        })),
      );
      if (insertError) throw new Error("CALENDAR_FREEBUSY_CACHE_REPLACE_FAILED");
    }
    await admin
      .from("calendar_busy_sources")
      .update({ last_error_code: null, last_refreshed_at: new Date().toISOString() })
      .eq("id", source.id);
    blockCount += blocks.length;
  }
  return { blockCount, requestId: input.requestId, sourceCount: sources.length };
}
