"use server";

import { createHash } from "node:crypto";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { GoogleCalendarClient } from "@/lib/google-calendar/client";
import { getGoogleCalendarEnvironment } from "@/lib/google-calendar/env";
import { loadCalendarEntity } from "@/lib/google-calendar/gateway";
import { mapCalendarEntity } from "@/lib/google-calendar/mapping";
import {
  hashSafeCalendarSnapshot,
  safeLocalSnapshot,
  safeRemoteSnapshot,
} from "@/lib/google-calendar/safe-event";
import { getGoogleAccessToken } from "@/lib/google-calendar/token-vault";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

const resolutionSchema = z.enum(["detach", "ignore", "keep_both", "keep_google", "keep_local"]);
const entityTypeSchema = z.enum(["assignment", "course_schedule", "exam"]);

export async function resolveCalendarConflictAction(formData: FormData): Promise<void> {
  const user = await requireAuthenticatedUser();
  const conflictId = z.string().uuid().parse(formData.get("conflictId"));
  const resolution = resolutionSchema.parse(formData.get("resolution"));
  const supabase = await createClient();
  const { data: conflict, error } = await supabase
    .from("calendar_sync_conflicts")
    .select(
      "id,status,calendar_connection_id,calendar_event_id,entity_type,entity_id,provider_event_id,remote_etag,resolution",
    )
    .eq("id", conflictId)
    .eq("user_id", user.id)
    .single();
  if (error) throw error;
  if (!conflict.calendar_event_id) throw new Error("CALENDAR_MAPPING_NOT_FOUND");
  const entityType = entityTypeSchema.parse(conflict.entity_type);
  if (conflict.status === "resolved" && conflict.resolution === resolution) return;
  if (conflict.status !== "open") throw new Error("CALENDAR_CONFLICT_STALE");
  if (resolution === "ignore") {
    const { error: ignoreError } = await supabase.rpc("ignore_calendar_sync_conflict", {
      p_conflict_id: conflict.id,
    });
    if (ignoreError) throw ignoreError;
    revalidatePath("/settings/integrations/google-calendar/conflicts");
    return;
  }
  const resolutionWorker = `web:${crypto.randomUUID()}`;
  const admin = createAdminClient();
  const { error: claimError } = await admin.rpc("claim_calendar_sync_conflict", {
    p_conflict_id: conflict.id,
    p_lock_timeout_seconds: 300,
    p_worker_id: resolutionWorker,
  });
  if (claimError) throw new Error("CALENDAR_CONFLICT_NOT_CLAIMABLE");
  const [{ data: connection, error: connectionError }, { data: mapping, error: mappingError }] =
    await Promise.all([
      admin
        .from("calendar_connections")
        .select("id,user_id,status,calendar_id")
        .eq("id", conflict.calendar_connection_id)
        .eq("user_id", user.id)
        .single(),
      admin
        .from("calendar_events")
        .select("id,provider_event_id,provider_etag")
        .eq("id", conflict.calendar_event_id)
        .eq("user_id", user.id)
        .single(),
    ]);
  if (connectionError || mappingError || connection.status !== "active" || !connection.calendar_id)
    throw new Error("CALENDAR_CONNECTION_NOT_ACTIVE");
  if (resolution === "detach") {
    await admin
      .from("calendar_events")
      .update({ detached_at: new Date().toISOString(), sync_status: "synced" })
      .eq("id", mapping.id);
    await admin
      .from("calendar_sync_jobs")
      .update({ status: "cancelled", completed_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .eq("entity_type", conflict.entity_type)
      .eq("entity_id", conflict.entity_id)
      .in("status", ["pending", "retry_wait"]);
  } else {
    const accessToken = await getGoogleAccessToken(connection.id);
    const client = new GoogleCalendarClient(accessToken);
    const current = await client.getEvent(connection.calendar_id, conflict.provider_event_id);
    if (current && conflict.remote_etag && current.etag !== conflict.remote_etag)
      throw new Error("CALENDAR_CONFLICT_STALE_ETAG");
    const entity = await loadCalendarEntity(user.id, entityType, conflict.entity_id);
    const environment = getGoogleCalendarEnvironment();
    const localEvent = mapCalendarEntity(entity, {
      appUrl: process.env.APP_URL ?? "http://localhost:3000",
      assignmentMinutes: environment.GOOGLE_CALENDAR_ASSIGNMENT_BLOCK_MINUTES,
      examMinutes: environment.GOOGLE_CALENDAR_DEFAULT_EXAM_DURATION_MINUTES,
      timeZone: environment.GOOGLE_CALENDAR_TIMEZONE,
    });
    if (resolution === "keep_google") {
      if (!current) throw new Error("CALENDAR_REMOTE_DELETED");
      const remote = safeRemoteSnapshot(entityType, current);
      if (!remote || entityType === "course_schedule")
        throw new Error("CALENDAR_RECURRING_CONFLICT");
      const remoteHash = hashSafeCalendarSnapshot(entityType, remote);
      const suppression = new Date(Date.now() + 2 * 60_000).toISOString();
      await admin
        .from("calendar_events")
        .update({
          base_hash: remoteHash,
          last_local_hash: remoteHash,
          last_remote_hash: remoteHash,
          last_sync_origin: "conflict_resolution",
          provider_etag: current.etag,
          sync_status: "synced",
          sync_suppressed_until: suppression,
        })
        .eq("id", mapping.id);
      const { error: applyError } =
        entityType === "assignment"
          ? await admin
              .from("assignments")
              .update({ due_at: remote.startAt, title: remote.title })
              .eq("id", conflict.entity_id)
          : await admin
              .from("exams")
              .update({ exam_at: remote.startAt, location: remote.location, title: remote.title })
              .eq("id", conflict.entity_id);
      if (applyError) throw applyError;
    } else {
      const providerEvent =
        resolution === "keep_both"
          ? await client.insertEvent(connection.calendar_id, {
              ...localEvent,
              id: createHash("sha256")
                .update(`keep-both:${conflict.id}`)
                .digest("hex")
                .slice(0, 52),
            })
          : current
            ? await client.updateEvent(connection.calendar_id, current.id, localEvent, current.etag)
            : await client.insertEvent(connection.calendar_id, localEvent);
      const local = safeLocalSnapshot(entity, localEvent);
      const localHash = hashSafeCalendarSnapshot(entityType, local);
      await admin
        .from("calendar_events")
        .update({
          base_hash: localHash,
          detached_at: null,
          last_local_hash: localHash,
          last_remote_hash: localHash,
          last_sync_origin: "conflict_resolution",
          provider_etag: providerEvent.etag,
          provider_event_id: providerEvent.id,
          provider_html_link: providerEvent.htmlLink ?? null,
          provider_ical_uid: providerEvent.iCalUID ?? null,
          sync_status: "synced",
        })
        .eq("id", mapping.id);
    }
  }
  const databaseResolution = resolution === "keep_both" ? "keep_both" : resolution;
  const { error: resolutionError } = await admin.rpc("complete_calendar_sync_conflict_resolution", {
    p_conflict_id: conflict.id,
    p_resolution: databaseResolution,
    p_worker_id: resolutionWorker,
  });
  if (resolutionError) throw resolutionError;
  revalidatePath("/settings/integrations/google-calendar/conflicts");
  revalidatePath("/settings/integrations");
}
