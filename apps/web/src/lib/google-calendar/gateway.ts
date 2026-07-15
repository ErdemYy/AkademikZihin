import "server-only";

import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin";

import { GoogleCalendarClient, type GoogleEventResponse } from "./client";
import { getGoogleCalendarEnvironment } from "./env";
import { GoogleCalendarError } from "./errors";
import {
  type CalendarEntity,
  deterministicGoogleEventId,
  hashCalendarEvent,
  mapCalendarEntity,
  retryDelaySeconds,
} from "./mapping";
import { getGoogleAccessToken } from "./token-vault";

const uuidSchema = z.string().uuid();

const loadEntity = async (
  userId: string,
  entityType: string,
  entityId: string,
): Promise<CalendarEntity> => {
  const admin = createAdminClient();
  if (entityType === "assignment") {
    const { data, error } = await admin
      .from("assignments")
      .select("id, user_id, title, due_at, priority, status, courses(name)")
      .eq("id", entityId)
      .eq("user_id", userId)
      .single();
    if (error || !data.due_at) throw new Error("CALENDAR_ENTITY_NOT_SYNCABLE");
    return {
      courseName: data.courses?.name ?? null,
      dueAt: data.due_at,
      id: data.id,
      priority: data.priority,
      status: data.status,
      title: data.title,
      type: "assignment",
      userId: data.user_id,
    };
  }
  if (entityType === "exam") {
    const { data, error } = await admin
      .from("exams")
      .select("id, user_id, title, exam_at, exam_type, location, target_grade, courses(name)")
      .eq("id", entityId)
      .eq("user_id", userId)
      .single();
    if (error || !data.courses) throw new Error("CALENDAR_ENTITY_NOT_SYNCABLE");
    return {
      courseName: data.courses.name,
      examAt: data.exam_at,
      examType: data.exam_type,
      id: data.id,
      location: data.location,
      targetGrade: data.target_grade,
      title: data.title,
      type: "exam",
      userId: data.user_id,
    };
  }
  if (entityType === "course_schedule") {
    const { data, error } = await admin
      .from("course_schedules")
      .select(
        "id, user_id, day_of_week, start_time, end_time, start_date, end_date, location, courses(name)",
      )
      .eq("id", entityId)
      .eq("user_id", userId)
      .single();
    if (error || !data.courses) throw new Error("CALENDAR_ENTITY_NOT_SYNCABLE");
    return {
      courseName: data.courses.name,
      dayOfWeek: data.day_of_week,
      endDate: data.end_date,
      endTime: data.end_time,
      id: data.id,
      location: data.location,
      startDate: data.start_date,
      startTime: data.start_time,
      title: data.courses.name,
      type: "course_schedule",
      userId: data.user_id,
    };
  }
  throw new Error("CALENDAR_ENTITY_TYPE_UNSUPPORTED");
};

const getEventOrNull = async (
  client: GoogleCalendarClient,
  calendarId: string,
  eventId: string,
): Promise<GoogleEventResponse | null> => {
  try {
    return await client.getEvent(calendarId, eventId);
  } catch (error) {
    if (error instanceof GoogleCalendarError && error.code === "GOOGLE_EVENT_NOT_FOUND")
      return null;
    throw error;
  }
};

export interface CalendarJobExecutionResult {
  readonly jobId: string;
  readonly requestId: string;
  readonly status: "conflict" | "failed" | "retry_wait" | "succeeded";
}

export const executeCalendarJob = async (input: {
  fetchImplementation?: typeof fetch;
  jobId: string;
  requestId: string;
  workerId: string;
}): Promise<CalendarJobExecutionResult> => {
  const jobId = uuidSchema.parse(input.jobId);
  const admin = createAdminClient();
  const { data: job, error: claimError } = await admin.rpc("claim_calendar_sync_job", {
    p_job_id: jobId,
    p_lock_timeout_seconds: 300,
    p_worker_id: input.workerId,
  });
  if (claimError || !job) throw new Error("CALENDAR_JOB_NOT_CLAIMABLE");

  try {
    const [{ data: connection, error: connectionError }, { data: mapping }] = await Promise.all([
      admin
        .from("calendar_connections")
        .select("id, user_id, status, calendar_id")
        .eq("id", job.calendar_connection_id)
        .single(),
      admin
        .from("calendar_events")
        .select("provider_event_id, provider_etag, event_hash")
        .eq("user_id", job.user_id)
        .eq("entity_type", job.entity_type)
        .eq("entity_id", job.entity_id)
        .maybeSingle(),
    ]);
    if (connectionError || connection.status !== "active" || !connection.calendar_id)
      throw new Error("CALENDAR_CONNECTION_NOT_ACTIVE");
    const accessToken = await getGoogleAccessToken(
      connection.id,
      input.fetchImplementation ?? fetch,
    );
    const client = new GoogleCalendarClient(accessToken, input.fetchImplementation ?? fetch);
    const deterministicId = deterministicGoogleEventId(
      job.user_id,
      job.entity_type as "assignment" | "course_schedule" | "exam",
      job.entity_id,
    );

    if (job.operation === "delete") {
      if (mapping) {
        try {
          await client.deleteEvent(
            connection.calendar_id,
            mapping.provider_event_id,
            mapping.provider_etag,
          );
        } catch (error) {
          if (!(error instanceof GoogleCalendarError && error.code === "GOOGLE_EVENT_NOT_FOUND"))
            throw error;
        }
      }
      const { error } = await admin.rpc("complete_calendar_sync_job", {
        p_deleted: true,
        p_event_hash: mapping?.event_hash ?? job.payload_hash,
        p_job_id: job.id,
        p_provider_calendar_id: connection.calendar_id,
        p_provider_etag: mapping?.provider_etag ?? "",
        p_provider_event_id: mapping?.provider_event_id ?? deterministicId,
        p_provider_html_link: "",
        p_provider_ical_uid: "",
        p_provider_modified_at: new Date().toISOString(),
        p_worker_id: input.workerId,
      });
      if (error) throw new Error("CALENDAR_JOB_COMPLETE_FAILED");
      return { jobId, requestId: input.requestId, status: "succeeded" };
    }

    const entity = await loadEntity(job.user_id, job.entity_type, job.entity_id);
    const environment = getGoogleCalendarEnvironment();
    const event = mapCalendarEntity(entity, {
      appUrl: process.env.APP_URL ?? "http://localhost:3000",
      assignmentMinutes: environment.GOOGLE_CALENDAR_ASSIGNMENT_BLOCK_MINUTES,
      examMinutes: environment.GOOGLE_CALENDAR_DEFAULT_EXAM_DURATION_MINUTES,
      timeZone: environment.GOOGLE_CALENDAR_TIMEZONE,
    });
    const eventHash = hashCalendarEvent(event);
    let providerEvent: GoogleEventResponse;
    if (mapping) {
      const current = await getEventOrNull(
        client,
        connection.calendar_id,
        mapping.provider_event_id,
      );
      providerEvent = current
        ? await client.updateEvent(
            connection.calendar_id,
            mapping.provider_event_id,
            event,
            mapping.provider_etag ?? current.etag,
          )
        : await client.insertEvent(connection.calendar_id, event);
    } else {
      const recovered = await getEventOrNull(client, connection.calendar_id, deterministicId);
      if (recovered) {
        providerEvent = await client.updateEvent(
          connection.calendar_id,
          deterministicId,
          event,
          recovered.etag,
        );
      } else {
        try {
          providerEvent = await client.insertEvent(connection.calendar_id, event);
        } catch (error) {
          if (!(error instanceof GoogleCalendarError && error.status === 409)) throw error;
          const duplicate = await getEventOrNull(client, connection.calendar_id, deterministicId);
          if (!duplicate) throw error;
          providerEvent = duplicate;
        }
      }
    }
    const { error: completeError } = await admin.rpc("complete_calendar_sync_job", {
      p_deleted: false,
      p_event_hash: eventHash,
      p_job_id: job.id,
      p_provider_calendar_id: connection.calendar_id,
      p_provider_etag: providerEvent.etag,
      p_provider_event_id: providerEvent.id,
      p_provider_html_link: providerEvent.htmlLink ?? "",
      p_provider_ical_uid: providerEvent.iCalUID ?? "",
      p_provider_modified_at: providerEvent.updated ?? new Date().toISOString(),
      p_worker_id: input.workerId,
    });
    if (completeError) throw new Error("CALENDAR_JOB_COMPLETE_FAILED");
    return { jobId, requestId: input.requestId, status: "succeeded" };
  } catch (error) {
    const googleError =
      error instanceof GoogleCalendarError
        ? error
        : new GoogleCalendarError("GOOGLE_INVALID_RESPONSE", false);
    const status =
      googleError.code === "GOOGLE_CONFLICT"
        ? "conflict"
        : googleError.retryable && job.attempt_count < job.max_attempts
          ? "retry_wait"
          : "failed";
    const availableAt =
      status === "retry_wait"
        ? new Date(Date.now() + retryDelaySeconds(job.attempt_count, job.id) * 1_000).toISOString()
        : undefined;
    await admin.rpc("fail_calendar_sync_job", {
      ...(availableAt ? { p_available_at: availableAt } : {}),
      p_error_code: googleError.code,
      p_error_message: googleError.message,
      p_job_id: job.id,
      p_status: status,
      p_worker_id: input.workerId,
    });
    return { jobId, requestId: input.requestId, status };
  }
};
