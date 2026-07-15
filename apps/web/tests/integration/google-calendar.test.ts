// @vitest-environment node

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { GoogleCalendarClient } from "../../src/lib/google-calendar/client";
import { resetGoogleCalendarEnvironmentForTests } from "../../src/lib/google-calendar/env";
import { GoogleCalendarError } from "../../src/lib/google-calendar/errors";
import type { GoogleEventBody } from "../../src/lib/google-calendar/mapping";
import {
  buildAuthorizationUrl,
  createOAuthState,
  createPkceChallenge,
  createPkceVerifier,
  exchangeAuthorizationCode,
  refreshGoogleAccessToken,
} from "../../src/lib/google-calendar/oauth";
import { startMockGoogleServer } from "../../src/test/google-calendar/mock-server";

let mock: Awaited<ReturnType<typeof startMockGoogleServer>>;
let calendarId = "";
let accessToken = "";
const event: GoogleEventBody = {
  description: "Integration fixture",
  end: { dateTime: "2026-07-20T13:15:00.000Z", timeZone: "Europe/Istanbul" },
  extendedProperties: {
    private: {
      akademikzihinEntityId: "10000000-0000-4000-8000-000000000001",
      akademikzihinEntityType: "assignment",
      akademikzihinUserIdHash: "0123456789abcdef",
      akademikzihinVersion: "1",
    },
  },
  id: "abcdef1234567890",
  start: { dateTime: "2026-07-20T13:00:00.000Z", timeZone: "Europe/Istanbul" },
  summary: "Teslim: Integration",
  transparency: "transparent",
  visibility: "default",
};

const scenarioFetch =
  (scenario: string): typeof fetch =>
  (input, init = {}) =>
    fetch(input, {
      ...init,
      headers: {
        ...Object.fromEntries(new Headers(init.headers).entries()),
        "X-Mock-Google-Scenario": scenario,
      },
    });

describe.sequential("Mock Google OAuth ve Calendar API", () => {
  beforeAll(async () => {
    mock = await startMockGoogleServer();
    Object.assign(process.env, {
      APP_URL: "http://localhost:3000",
      GOOGLE_CALENDAR_API_BASE_URL: `${mock.baseUrl}/calendar/v3`,
      GOOGLE_CALENDAR_ASSIGNMENT_BLOCK_MINUTES: "15",
      GOOGLE_CALENDAR_AUTH_URL: `${mock.baseUrl}/oauth/authorize`,
      GOOGLE_CALENDAR_DEFAULT_EXAM_DURATION_MINUTES: "120",
      GOOGLE_CALENDAR_NAME: "AkademikZihin",
      GOOGLE_CALENDAR_REQUEST_TIMEOUT_MS: "500",
      GOOGLE_CALENDAR_TIMEZONE: "Europe/Istanbul",
      GOOGLE_CALENDAR_TOKEN_URL: `${mock.baseUrl}/token`,
      GOOGLE_CLIENT_ID: "mock-google-client-id",
      GOOGLE_CLIENT_SECRET: "mock-google-client-secret",
      GOOGLE_OAUTH_REDIRECT_URI: "http://localhost:3000/api/integrations/google-calendar/callback",
      GOOGLE_OAUTH_SCOPES: "https://www.googleapis.com/auth/calendar.app.created",
      GOOGLE_OAUTH_STATE_TTL_SECONDS: "600",
      GOOGLE_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 5).toString("base64url"),
      GOOGLE_TOKEN_ENCRYPTION_KEY_VERSION: "1",
      N8N_CALENDAR_GATEWAY_JWT_AUDIENCE: "akademikzihin-calendar-gateway",
      N8N_CALENDAR_GATEWAY_JWT_ISSUER: "akademikzihin-n8n",
      N8N_CALENDAR_GATEWAY_JWT_SECRET: "mock-calendar-gateway-secret-32-chars",
      N8N_CALENDAR_GATEWAY_JWT_TTL_SECONDS: "60",
    });
    resetGoogleCalendarEnvironmentForTests();
  });

  afterAll(async () => mock.close());

  it("PKCE OAuth authorization ve token exchange akışını tamamlar", async () => {
    const verifier = createPkceVerifier();
    const state = createOAuthState();
    const authorization = buildAuthorizationUrl({
      challenge: createPkceChallenge(verifier),
      firstConnection: true,
      state,
    });
    const consent = await fetch(authorization, { redirect: "manual" });
    expect(consent.status).toBe(302);
    const callback = new URL(consent.headers.get("location")!);
    expect(callback.searchParams.get("state")).toBe(state);
    const tokens = await exchangeAuthorizationCode(callback.searchParams.get("code")!, verifier);
    expect(tokens.refresh_token).toBe("mock-refresh-token");
    expect(tokens.scope).toBe("https://www.googleapis.com/auth/calendar.app.created");
    accessToken = tokens.access_token;
  });

  it("dedicated calendar ve event create/get/update/delete yapar", async () => {
    const client = new GoogleCalendarClient(accessToken);
    const calendar = await client.createCalendar();
    calendarId = calendar.id;
    const inserted = await client.insertEvent(calendarId, event);
    expect(inserted.id).toBe(event.id);
    const found = await client.getEvent(calendarId, event.id);
    expect(found?.etag).toBe('"etag-1"');
    const updated = await client.updateEvent(
      calendarId,
      event.id,
      { ...event, summary: "Teslim: Güncel Integration" },
      found!.etag,
    );
    expect(updated.etag).toBe('"etag-2"');
    await client.deleteEvent(calendarId, event.id, updated.etag);
    await expect(client.getEvent(calendarId, event.id)).rejects.toMatchObject({
      code: "GOOGLE_EVENT_NOT_FOUND",
    });
  });

  it("insert response kaybından sonra deterministik ID ile event'i recover eder", async () => {
    const responseLossEvent = { ...event, id: "abcdef1234567891" };
    const lossy = new GoogleCalendarClient(accessToken, scenarioFetch("insert-response-loss"));
    await expect(lossy.insertEvent(calendarId, responseLossEvent)).rejects.toBeInstanceOf(
      GoogleCalendarError,
    );
    const recovered = await new GoogleCalendarClient(accessToken).getEvent(
      calendarId,
      responseLossEvent.id,
    );
    expect(recovered?.id).toBe(responseLossEvent.id);
  });

  it("412 conflict ile 429/503 retryable hataları ayırır", async () => {
    const client = new GoogleCalendarClient(accessToken);
    const conflictEvent = { ...event, id: "abcdef1234567892" };
    const inserted = await client.insertEvent(calendarId, conflictEvent);
    await expect(
      new GoogleCalendarClient(accessToken, scenarioFetch("etag-conflict")).updateEvent(
        calendarId,
        conflictEvent.id,
        conflictEvent,
        inserted.etag,
      ),
    ).rejects.toMatchObject({ code: "GOOGLE_CONFLICT", retryable: false });
    await expect(
      new GoogleCalendarClient(accessToken, scenarioFetch("quota")).getEvent(
        calendarId,
        conflictEvent.id,
      ),
    ).rejects.toMatchObject({ code: "GOOGLE_QUOTA_EXCEEDED", retryable: true });
    await expect(
      new GoogleCalendarClient(accessToken, scenarioFetch("transient")).getEvent(
        calendarId,
        conflictEvent.id,
      ),
    ).rejects.toMatchObject({ code: "GOOGLE_TRANSIENT", retryable: true });
  });

  it("tam ve artımlı sync pagination, cancelled ve 410 sözleşmesini uygular", async () => {
    const firstId = "abcdef1234567901";
    const secondId = "abcdef1234567902";
    await fetch(`${mock.baseUrl}/__mock/remote-event`, {
      body: JSON.stringify({ calendarId, event: { ...event, id: firstId } }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
    await fetch(`${mock.baseUrl}/__mock/remote-event`, {
      body: JSON.stringify({ calendarId, event: { ...event, id: secondId } }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
    const client = new GoogleCalendarClient(accessToken);
    const firstPage = await client.listEvents(calendarId, { maxResults: 1 });
    expect(firstPage.items).toHaveLength(1);
    expect(firstPage.nextPageToken).toBeDefined();
    const finalPage = await client.listEvents(calendarId, {
      maxResults: 50,
      pageToken: firstPage.nextPageToken,
    });
    expect(finalPage.nextSyncToken).toMatch(/^sync-/u);
    await fetch(`${mock.baseUrl}/__mock/remote-event`, {
      body: JSON.stringify({
        calendarId,
        event: { ...event, id: secondId, status: "cancelled" },
      }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
    const incremental = await client.listEvents(calendarId, {
      syncToken: finalPage.nextSyncToken,
    });
    expect(incremental.items).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: secondId, status: "cancelled" })]),
    );
    await expect(client.listEvents(calendarId, { syncToken: "expired" })).rejects.toMatchObject({
      code: "GOOGLE_SYNC_TOKEN_EXPIRED",
    });
  });

  it("CalendarList, FreeBusy ve watch/stop mock uçlarını ayrıntı sızdırmadan çalıştırır", async () => {
    const client = new GoogleCalendarClient(accessToken);
    const calendars = await client.listCalendars();
    expect(calendars).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: calendarId, accessRole: "owner" })]),
    );
    const busy = await client.queryFreeBusy({
      calendarIds: [calendarId],
      timeMax: "2026-07-21T00:00:00.000Z",
      timeMin: "2026-07-20T00:00:00.000Z",
      timeZone: "Europe/Istanbul",
    });
    expect(busy[calendarId]?.busy).toHaveLength(1);
    expect(JSON.stringify(busy)).not.toContain("summary");
    expect(JSON.stringify(busy)).not.toContain("attendees");
    const watched = await client.watchEvents({
      address: "https://example.test/api/webhooks/google-calendar",
      calendarId,
      channelId: "channel-00000000000000000000000000000001",
      expiration: Date.now() + 60_000,
      token: "raw-channel-token-not-recorded",
    });
    expect(watched.resourceId).toMatch(/^resource-/u);
    await expect(client.stopChannel(watched.id, watched.resourceId)).resolves.toBeNull();
  });

  it("zaman aşımını güvenli ve retryable hata olarak döndürür", async () => {
    const timeoutClient = new GoogleCalendarClient(accessToken, scenarioFetch("timeout"));
    await expect(timeoutClient.getCalendar(calendarId)).rejects.toMatchObject({
      code: "GOOGLE_TIMEOUT",
      retryable: true,
    });
  });

  it("refresh rotation ve invalid_grant davranışını doğrular", async () => {
    const rotated = await refreshGoogleAccessToken(
      "mock-refresh-token",
      scenarioFetch("token-rotation"),
    );
    expect(rotated.refresh_token).toBe("mock-refresh-token-rotated");
    await expect(
      refreshGoogleAccessToken("mock-refresh-token", scenarioFetch("invalid-grant")),
    ).rejects.toMatchObject({ code: "GOOGLE_REAUTHORIZATION_REQUIRED", retryable: false });
  });

  it("mock request kayıtları token ve Authorization değeri içermez", async () => {
    expect(mock.requests.length).toBeGreaterThan(5);
    const serialized = JSON.stringify(mock.requests);
    expect(serialized).not.toContain("mock-access-token");
    expect(serialized).not.toContain("mock-refresh-token");
    expect(serialized).not.toContain("Authorization");
  });
});
