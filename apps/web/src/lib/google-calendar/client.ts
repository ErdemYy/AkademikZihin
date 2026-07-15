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
const eventSchema = z.object({
  etag: z.string().min(1),
  htmlLink: z.string().url().optional(),
  iCalUID: z.string().optional(),
  id: z.string().min(1),
  updated: z.string().datetime({ offset: true }).optional(),
});
export type GoogleEventResponse = z.infer<typeof eventSchema>;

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
