import "server-only";

import type { Database } from "@akademikzihin/shared-types";
import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin";

import { GoogleCalendarClient, type GoogleEventResponse } from "./client";
import { getGoogleCalendarEnvironment } from "./env";
import { GoogleCalendarError } from "./errors";
import { loadCalendarEntity } from "./gateway";
import { type CalendarEntityType, calendarUserHash, mapCalendarEntity } from "./mapping";
import {
  hashSafeCalendarSnapshot,
  type SafeCalendarSnapshot,
  safeLocalSnapshot,
  safeRemoteSnapshot,
} from "./safe-event";
import { encryptCalendarSyncToken, readCalendarSyncToken } from "./sync-token-vault";
import { getGoogleAccessToken } from "./token-vault";

const uuidSchema = z.string().uuid();
const entityTypeSchema = z.enum(["assignment", "course_schedule", "exam"]);

type Mapping = {
  base_hash: string | null;
  calendar_connection_id: string;
  entity_id: string;
  entity_type: CalendarEntityType;
  id: string;
  last_local_hash: string | null;
  last_remote_hash: string | null;
  provider_etag: string | null;
  provider_event_id: string;
};

const createConflict = async (input: {
  conflictType:
    | "both_modified"
    | "etag_mismatch"
    | "recurring_instance_modified"
    | "recurring_series_modified"
    | "remote_deleted"
    | "scope_or_access_changed";
  connectionId: string;
  event: GoogleEventResponse;
  local: SafeCalendarSnapshot | null;
  localHash: string | null;
  mapping: Mapping;
  reasonCode: string;
  remote: SafeCalendarSnapshot | null;
  remoteHash: string;
  userId: string;
}): Promise<void> => {
  const admin = createAdminClient();
  const { error } = await admin.from("calendar_sync_conflicts").upsert(
    {
      base_hash: input.mapping.base_hash,
      calendar_connection_id: input.connectionId,
      calendar_event_id: input.mapping.id,
      conflict_type: input.conflictType,
      entity_id: input.mapping.entity_id,
      entity_type: input.mapping.entity_type,
      local_hash: input.localHash,
      local_location: input.local?.location ?? null,
      local_start_at: input.local?.startAt ?? null,
      local_title: input.local?.title ?? null,
      provider_event_id: input.event.id,
      reason_code: input.reasonCode,
      remote_etag: input.event.etag,
      remote_hash: input.remoteHash,
      remote_location: input.remote?.location ?? null,
      remote_start_at: input.remote?.startAt ?? null,
      remote_title: input.remote?.title ?? null,
      status: "open",
      user_id: input.userId,
    },
    {
      onConflict: "calendar_connection_id,provider_event_id,conflict_type,remote_hash,status",
      ignoreDuplicates: true,
    },
  );
  if (error) throw new Error("CALENDAR_SYNC_CONFLICT_WRITE_FAILED");
  await admin
    .from("calendar_events")
    .update({ error_code: "CALENDAR_SYNC_CONFLICT", sync_status: "conflict" })
    .eq("id", input.mapping.id);
};

const resolveTrustedMapping = async (input: {
  connectionId: string;
  event: GoogleEventResponse;
  providerCalendarId: string;
  userId: string;
}): Promise<Mapping | null> => {
  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("calendar_events")
    .select(
      "id, calendar_connection_id, entity_type, entity_id, provider_event_id, provider_etag, base_hash, last_local_hash, last_remote_hash",
    )
    .eq("calendar_connection_id", input.connectionId)
    .eq("provider_event_id", input.event.id)
    .maybeSingle();
  if (existing) return existing as Mapping;

  const properties = input.event.extendedProperties?.private;
  const parsedType = entityTypeSchema.safeParse(properties?.akademikzihinEntityType);
  const parsedId = uuidSchema.safeParse(properties?.akademikzihinEntityId);
  if (
    !parsedType.success ||
    !parsedId.success ||
    properties?.akademikzihinUserIdHash !== calendarUserHash(input.userId)
  )
    return null;
  let entity;
  try {
    entity = await loadCalendarEntity(input.userId, parsedType.data, parsedId.data);
  } catch {
    return null;
  }
  const environment = getGoogleCalendarEnvironment();
  const localEvent = mapCalendarEntity(entity, {
    appUrl: process.env.APP_URL ?? "http://localhost:3000",
    assignmentMinutes: environment.GOOGLE_CALENDAR_ASSIGNMENT_BLOCK_MINUTES,
    examMinutes: environment.GOOGLE_CALENDAR_DEFAULT_EXAM_DURATION_MINUTES,
    timeZone: environment.GOOGLE_CALENDAR_TIMEZONE,
  });
  const local = safeLocalSnapshot(entity, localEvent);
  const localHash = hashSafeCalendarSnapshot(parsedType.data, local);
  const remote = safeRemoteSnapshot(parsedType.data, input.event);
  const remoteHash = remote ? hashSafeCalendarSnapshot(parsedType.data, remote) : localHash;
  const { data: inserted, error } = await admin
    .from("calendar_events")
    .insert({
      base_hash: localHash === remoteHash ? remoteHash : null,
      calendar_connection_id: input.connectionId,
      entity_id: parsedId.data,
      entity_type: parsedType.data,
      event_hash: localHash,
      last_local_hash: localHash,
      last_remote_hash: remoteHash,
      last_sync_origin: "inbound",
      provider_calendar_id: input.providerCalendarId,
      provider_etag: input.event.etag,
      provider_event_id: input.event.id,
      provider_html_link: input.event.htmlLink ?? null,
      provider_ical_uid: input.event.iCalUID ?? null,
      sync_direction: "bidirectional",
      sync_status: "synced",
      user_id: input.userId,
    })
    .select(
      "id, calendar_connection_id, entity_type, entity_id, provider_event_id, provider_etag, base_hash, last_local_hash, last_remote_hash",
    )
    .single();
  if (error) throw new Error("CALENDAR_MAPPING_RECOVERY_FAILED");
  return inserted as Mapping;
};

const updateMapping = async (
  mappingId: string,
  values: Database["public"]["Tables"]["calendar_events"]["Update"],
): Promise<void> => {
  const { error } = await createAdminClient()
    .from("calendar_events")
    .update(values)
    .eq("id", mappingId);
  if (error) throw new Error("CALENDAR_MAPPING_UPDATE_FAILED");
};

const applyRemoteSnapshot = async (input: {
  entityId: string;
  entityType: CalendarEntityType;
  mappingId: string;
  remote: SafeCalendarSnapshot;
  remoteHash: string;
  event: GoogleEventResponse;
}): Promise<void> => {
  const admin = createAdminClient();
  const suppression = new Date(Date.now() + 2 * 60_000).toISOString();
  await updateMapping(input.mappingId, {
    base_hash: input.remoteHash,
    last_local_hash: input.remoteHash,
    last_remote_hash: input.remoteHash,
    last_sync_origin: "inbound",
    provider_etag: input.event.etag,
    sync_status: "synced",
    sync_suppressed_until: suppression,
  });
  const { error } =
    input.entityType === "assignment"
      ? await admin
          .from("assignments")
          .update({ due_at: input.remote.startAt, title: input.remote.title })
          .eq("id", input.entityId)
      : await admin
          .from("exams")
          .update({
            exam_at: input.remote.startAt,
            location: input.remote.location,
            title: input.remote.title,
          })
          .eq("id", input.entityId);
  if (error) throw new Error("CALENDAR_REMOTE_APPLY_FAILED");
};

const processRemoteEvent = async (input: {
  connectionId: string;
  event: GoogleEventResponse;
  providerCalendarId: string;
  userId: string;
}): Promise<void> => {
  const mapping = await resolveTrustedMapping(input);
  if (!mapping) return;
  const environment = getGoogleCalendarEnvironment();
  const entity = await loadCalendarEntity(input.userId, mapping.entity_type, mapping.entity_id);
  const localEvent = mapCalendarEntity(entity, {
    appUrl: process.env.APP_URL ?? "http://localhost:3000",
    assignmentMinutes: environment.GOOGLE_CALENDAR_ASSIGNMENT_BLOCK_MINUTES,
    examMinutes: environment.GOOGLE_CALENDAR_DEFAULT_EXAM_DURATION_MINUTES,
    timeZone: environment.GOOGLE_CALENDAR_TIMEZONE,
  });
  const local = safeLocalSnapshot(entity, localEvent);
  const localHash = hashSafeCalendarSnapshot(mapping.entity_type, local);
  const remote = safeRemoteSnapshot(mapping.entity_type, input.event);
  const remoteHash = remote
    ? hashSafeCalendarSnapshot(mapping.entity_type, remote)
    : (mapping.last_remote_hash ?? localHash);

  if (input.event.status === "cancelled") {
    await createConflict({
      conflictType: "remote_deleted",
      connectionId: input.connectionId,
      event: input.event,
      local,
      localHash,
      mapping,
      reasonCode: "CALENDAR_REMOTE_DELETED",
      remote: null,
      remoteHash,
      userId: input.userId,
    });
    return;
  }
  if (input.event.recurringEventId) {
    await createConflict({
      conflictType: "recurring_instance_modified",
      connectionId: input.connectionId,
      event: input.event,
      local,
      localHash,
      mapping,
      reasonCode: "CALENDAR_RECURRING_CONFLICT",
      remote,
      remoteHash,
      userId: input.userId,
    });
    return;
  }
  if (!remote) {
    await createConflict({
      conflictType: "scope_or_access_changed",
      connectionId: input.connectionId,
      event: input.event,
      local,
      localHash,
      mapping,
      reasonCode: "CALENDAR_REMOTE_SAFE_FIELDS_INVALID",
      remote: null,
      remoteHash,
      userId: input.userId,
    });
    return;
  }
  const localChanged = mapping.base_hash !== null && localHash !== mapping.base_hash;
  const remoteChanged = mapping.base_hash !== null && remoteHash !== mapping.base_hash;
  if (mapping.entity_type === "course_schedule" && remoteChanged) {
    await createConflict({
      conflictType: "recurring_series_modified",
      connectionId: input.connectionId,
      event: input.event,
      local,
      localHash,
      mapping,
      reasonCode: "CALENDAR_RECURRING_CONFLICT",
      remote,
      remoteHash,
      userId: input.userId,
    });
    return;
  }
  if (!mapping.base_hash && localHash !== remoteHash) {
    await createConflict({
      conflictType: "both_modified",
      connectionId: input.connectionId,
      event: input.event,
      local,
      localHash,
      mapping,
      reasonCode: "CALENDAR_SYNC_BASELINE_REQUIRED",
      remote,
      remoteHash,
      userId: input.userId,
    });
    return;
  }
  if (localChanged && remoteChanged) {
    await createConflict({
      conflictType: "both_modified",
      connectionId: input.connectionId,
      event: input.event,
      local,
      localHash,
      mapping,
      reasonCode: "CALENDAR_SYNC_CONFLICT",
      remote,
      remoteHash,
      userId: input.userId,
    });
    return;
  }
  if (remoteChanged && mapping.entity_type !== "course_schedule") {
    await applyRemoteSnapshot({
      entityId: mapping.entity_id,
      entityType: mapping.entity_type,
      event: input.event,
      mappingId: mapping.id,
      remote,
      remoteHash,
    });
    return;
  }
  await updateMapping(mapping.id, {
    base_hash: mapping.base_hash ?? remoteHash,
    last_local_hash: localHash,
    last_remote_hash: remoteHash,
    provider_etag: input.event.etag,
    sync_direction: "bidirectional",
    sync_status: localChanged ? "pending" : "synced",
  });
};

export interface InboundSyncResult {
  readonly changeCount: number;
  readonly connectionId: string;
  readonly mode: "full" | "incremental" | "recovery_required";
  readonly requestId: string;
}

export async function executeCalendarInboundSync(input: {
  connectionId: string;
  fetchImplementation?: typeof fetch;
  forceFull?: boolean;
  requestId: string;
  workerId: string;
}): Promise<InboundSyncResult> {
  const connectionId = uuidSchema.parse(input.connectionId);
  const admin = createAdminClient();
  const { data: state, error: claimError } = await admin.rpc("claim_calendar_sync_state", {
    p_connection_id: connectionId,
    p_force_full: input.forceFull ?? false,
    p_lock_timeout_seconds: 300,
    p_worker_id: input.workerId,
  });
  if (claimError || !state) throw new Error("CALENDAR_SYNC_NOT_CLAIMABLE");
  const fullSync = Boolean(
    state.full_sync_required || !state.sync_token_present || input.forceFull,
  );
  try {
    const { data: connection, error: connectionError } = await admin
      .from("calendar_connections")
      .select("id,user_id,status,calendar_id")
      .eq("id", connectionId)
      .single();
    if (connectionError || connection.status !== "active" || !connection.calendar_id)
      throw new Error("CALENDAR_CONNECTION_NOT_ACTIVE");
    const fetchImplementation = input.fetchImplementation ?? fetch;
    const accessToken = await getGoogleAccessToken(connection.id, fetchImplementation);
    const client = new GoogleCalendarClient(accessToken, fetchImplementation);
    const syncToken = fullSync ? null : await readCalendarSyncToken(state.id);
    if (!fullSync && !syncToken) throw new Error("CALENDAR_SYNC_TOKEN_MISSING");
    const environment = getGoogleCalendarEnvironment();
    let pageToken: string | undefined;
    let nextSyncToken: string | undefined;
    let changeCount = 0;
    do {
      const page = await client.listEvents(connection.calendar_id, {
        maxResults: environment.GOOGLE_CALENDAR_INBOUND_PAGE_SIZE,
        ...(pageToken ? { pageToken } : {}),
        ...(syncToken ? { syncToken } : {}),
      });
      for (const event of page.items) {
        await processRemoteEvent({
          connectionId,
          event,
          providerCalendarId: connection.calendar_id,
          userId: connection.user_id,
        });
        changeCount += 1;
      }
      pageToken = page.nextPageToken;
      if (!pageToken) nextSyncToken = page.nextSyncToken;
    } while (pageToken);
    if (!nextSyncToken) throw new Error("CALENDAR_SYNC_PARTIAL_FAILURE");
    const encrypted = encryptCalendarSyncToken({
      connectionId,
      syncStateId: state.id,
      token: nextSyncToken,
      userId: connection.user_id,
    });
    const { data: completed, error: completionError } = await admin.rpc(
      "complete_calendar_inbound_sync",
      {
        p_change_count: changeCount,
        p_next_sync_token_encrypted: encrypted.envelope,
        p_sync_state_id: state.id,
        p_token_key_version: encrypted.keyVersion,
        p_was_full_sync: fullSync,
        p_worker_id: input.workerId,
      },
    );
    if (completionError || !completed) throw new Error("CALENDAR_SYNC_COMPLETE_FAILED");
    return {
      changeCount,
      connectionId,
      mode: fullSync ? "full" : "incremental",
      requestId: input.requestId,
    };
  } catch (error) {
    const expired =
      error instanceof GoogleCalendarError && error.code === "GOOGLE_SYNC_TOKEN_EXPIRED";
    const errorCode = expired
      ? "CALENDAR_SYNC_TOKEN_EXPIRED"
      : error instanceof Error && error.message.startsWith("CALENDAR_")
        ? error.message
        : "CALENDAR_SYNC_PARTIAL_FAILURE";
    console.error("Calendar inbound sync failed", {
      code: errorCode,
      kind: error instanceof Error ? error.name : "UnknownError",
    });
    await admin.rpc("fail_calendar_inbound_sync", {
      p_error_code: errorCode,
      p_sync_state_id: state.id,
      p_token_expired: expired,
      p_worker_id: input.workerId,
    });
    if (expired)
      return {
        changeCount: 0,
        connectionId,
        mode: "recovery_required",
        requestId: input.requestId,
      };
    throw error;
  }
}
