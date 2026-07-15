import "server-only";

import { z } from "zod";

import { getGoogleCalendarEnvironment } from "./env";
import { GoogleCalendarError, mapGoogleStatus } from "./errors";
import type { GoogleEventBody } from "./mapping";

const calendarSchema = z.object({
  id: z.string().min(1),
  summary: z.string().min(1),
  timeZone: z.string(),
});
export type GoogleCalendarResponse = z.infer<typeof calendarSchema>;
const eventDateSchema = z.object({
  date: z.string().optional(),
  dateTime: z.string().optional(),
  timeZone: z.string().optional(),
});
const eventSchema = z.object({
  etag: z.string().min(1),
  extendedProperties: z.object({ private: z.record(z.string(), z.string()).optional() }).optional(),
  htmlLink: z.string().url().optional(),
  iCalUID: z.string().optional(),
  id: z.string().min(1),
  location: z.string().optional(),
  originalStartTime: eventDateSchema.optional(),
  recurrence: z.array(z.string()).optional(),
  recurringEventId: z.string().optional(),
  start: eventDateSchema.optional(),
  status: z.enum(["cancelled", "confirmed", "tentative"]).optional(),
  summary: z.string().optional(),
  updated: z.string().datetime({ offset: true }).optional(),
});
export type GoogleEventResponse = z.infer<typeof eventSchema>;
const eventsListSchema = z.object({
  items: z.array(eventSchema).default([]),
  nextPageToken: z.string().min(1).optional(),
  nextSyncToken: z.string().min(1).optional(),
});
export type GoogleEventsListResponse = z.infer<typeof eventsListSchema>;
const calendarListSchema = z.object({
  items: z
    .array(
      z.object({
        accessRole: z.string().min(1),
        id: z.string().min(1),
        summary: z.string().min(1),
      }),
    )
    .default([]),
  nextPageToken: z.string().min(1).optional(),
});
const freeBusySchema = z.object({
  calendars: z.record(
    z.string(),
    z.object({
      busy: z
        .array(
          z.object({
            end: z.string().datetime({ offset: true }),
            start: z.string().datetime({ offset: true }),
          }),
        )
        .default([]),
      errors: z.array(z.object({ reason: z.string().optional() })).optional(),
    }),
  ),
});
const watchSchema = z.object({
  expiration: z.string().regex(/^\d+$/u).optional(),
  id: z.string().min(1),
  resourceId: z.string().min(1),
});

export class GoogleCalendarClient {
  public constructor(
    private readonly accessToken: string,
    private readonly fetchImplementation: typeof fetch = fetch,
  ) {}

  private async request<T>(input: {
    body?: unknown;
    etag?: string | null;
    method: "DELETE" | "GET" | "POST" | "PUT";
    path: string;
    schema?: z.ZodType<T>;
  }): Promise<T | null> {
    const environment = getGoogleCalendarEnvironment();
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      environment.GOOGLE_CALENDAR_REQUEST_TIMEOUT_MS,
    );
    try {
      const response = await this.fetchImplementation(
        new URL(input.path, `${environment.GOOGLE_CALENDAR_API_BASE_URL}/`),
        {
          ...(input.body === undefined ? {} : { body: JSON.stringify(input.body) }),
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${this.accessToken}`,
            ...(input.body === undefined ? {} : { "Content-Type": "application/json" }),
            ...(input.etag ? { "If-Match": input.etag } : {}),
          },
          method: input.method,
          signal: controller.signal,
        },
      );
      if (!response.ok) throw mapGoogleStatus(response.status);
      if (response.status === 204) return null;
      const value: unknown = await response.json().catch(() => null);
      if (!input.schema) return value as T;
      const parsed = input.schema.safeParse(value);
      if (!parsed.success) throw new GoogleCalendarError("GOOGLE_INVALID_RESPONSE", false);
      return parsed.data;
    } catch (error) {
      if (error instanceof GoogleCalendarError) throw error;
      if (controller.signal.aborted) throw new GoogleCalendarError("GOOGLE_TIMEOUT", true);
      throw new GoogleCalendarError("GOOGLE_UNAVAILABLE", true);
    } finally {
      clearTimeout(timeout);
    }
  }

  public async createCalendar(): Promise<z.infer<typeof calendarSchema>> {
    const environment = getGoogleCalendarEnvironment();
    const value = await this.request({
      body: {
        description:
          "AkademikZihin ders, ödev ve sınav etkinlikleri için uygulama tarafından yönetilen takvim.",
        summary: environment.GOOGLE_CALENDAR_NAME,
        timeZone: environment.GOOGLE_CALENDAR_TIMEZONE,
      },
      method: "POST",
      path: "calendars",
      schema: calendarSchema,
    });
    if (!value) throw new GoogleCalendarError("GOOGLE_INVALID_RESPONSE", false);
    return value;
  }

  public async getCalendar(calendarId: string): Promise<GoogleCalendarResponse> {
    const value = await this.request({
      method: "GET",
      path: `calendars/${encodeURIComponent(calendarId)}`,
      schema: calendarSchema,
    });
    if (!value) throw new GoogleCalendarError("GOOGLE_INVALID_RESPONSE", false);
    return value;
  }

  public getEvent(calendarId: string, eventId: string): Promise<GoogleEventResponse | null> {
    return this.request({
      method: "GET",
      path: `calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      schema: eventSchema,
    });
  }

  public async listEvents(
    calendarId: string,
    input: { pageToken?: string; syncToken?: string; maxResults?: number } = {},
  ): Promise<GoogleEventsListResponse> {
    const query = new URLSearchParams({
      maxResults: String(input.maxResults ?? 250),
      showDeleted: "true",
      singleEvents: "false",
      ...(input.pageToken ? { pageToken: input.pageToken } : {}),
      ...(input.syncToken ? { syncToken: input.syncToken } : {}),
    });
    const value = await this.request({
      method: "GET",
      path: `calendars/${encodeURIComponent(calendarId)}/events?${query}`,
      schema: eventsListSchema,
    });
    if (!value) throw new GoogleCalendarError("GOOGLE_INVALID_RESPONSE", false);
    return value;
  }

  public async listCalendars(): Promise<z.infer<typeof calendarListSchema>["items"]> {
    const calendars: z.infer<typeof calendarListSchema>["items"] = [];
    let pageToken: string | undefined;
    do {
      const query = new URLSearchParams({ ...(pageToken ? { pageToken } : {}) });
      const value = await this.request({
        method: "GET",
        path: `users/me/calendarList?${query}`,
        schema: calendarListSchema,
      });
      if (!value) throw new GoogleCalendarError("GOOGLE_INVALID_RESPONSE", false);
      calendars.push(...value.items);
      pageToken = value.nextPageToken;
    } while (pageToken);
    return calendars;
  }

  public async queryFreeBusy(input: {
    calendarIds: readonly string[];
    timeMax: string;
    timeMin: string;
    timeZone: string;
  }): Promise<z.infer<typeof freeBusySchema>["calendars"]> {
    const value = await this.request({
      body: {
        items: input.calendarIds.slice(0, 50).map((id) => ({ id })),
        timeMax: input.timeMax,
        timeMin: input.timeMin,
        timeZone: input.timeZone,
      },
      method: "POST",
      path: "freeBusy",
      schema: freeBusySchema,
    });
    if (!value) throw new GoogleCalendarError("GOOGLE_INVALID_RESPONSE", false);
    return value.calendars;
  }

  public async watchEvents(input: {
    address: string;
    calendarId: string;
    channelId: string;
    expiration: number;
    token: string;
  }): Promise<z.infer<typeof watchSchema>> {
    const value = await this.request({
      body: {
        address: input.address,
        expiration: input.expiration,
        id: input.channelId,
        token: input.token,
        type: "web_hook",
      },
      method: "POST",
      path: `calendars/${encodeURIComponent(input.calendarId)}/events/watch`,
      schema: watchSchema,
    });
    if (!value) throw new GoogleCalendarError("GOOGLE_INVALID_RESPONSE", false);
    return value;
  }

  public stopChannel(channelId: string, resourceId: string): Promise<null> {
    return this.request({
      body: { id: channelId, resourceId },
      method: "POST",
      path: "channels/stop",
    }) as Promise<null>;
  }

  public async insertEvent(
    calendarId: string,
    event: GoogleEventBody,
  ): Promise<GoogleEventResponse> {
    const value = await this.request({
      body: event,
      method: "POST",
      path: `calendars/${encodeURIComponent(calendarId)}/events`,
      schema: eventSchema,
    });
    if (!value) throw new GoogleCalendarError("GOOGLE_INVALID_RESPONSE", false);
    return value;
  }

  public async updateEvent(
    calendarId: string,
    eventId: string,
    event: GoogleEventBody,
    etag: string,
  ): Promise<GoogleEventResponse> {
    const value = await this.request({
      body: event,
      etag,
      method: "PUT",
      path: `calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      schema: eventSchema,
    });
    if (!value) throw new GoogleCalendarError("GOOGLE_INVALID_RESPONSE", false);
    return value;
  }

  public deleteEvent(calendarId: string, eventId: string, etag: string | null): Promise<null> {
    return this.request({
      etag,
      method: "DELETE",
      path: `calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    }) as Promise<null>;
  }

  public deleteCalendar(calendarId: string): Promise<null> {
    return this.request({
      method: "DELETE",
      path: `calendars/${encodeURIComponent(calendarId)}`,
    }) as Promise<null>;
  }
}
