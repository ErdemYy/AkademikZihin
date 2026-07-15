// @vitest-environment node

import { SignJWT } from "jose";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { verifyCalendarGatewayRequest, verifyCalendarWorkflowRequest } from "./auth";
import { GoogleCalendarClient } from "./client";
import { decryptSecret, encryptedEnvelopeSchema, encryptSecret } from "./encryption";
import { resetGoogleCalendarEnvironmentForTests } from "./env";
import { mapGoogleStatus, redactSecrets } from "./errors";
import {
  calendarJobIdempotencyKey,
  deterministicGoogleEventId,
  hashCalendarEvent,
  mapCalendarEntity,
  retryDelaySeconds,
  safeGoogleCalendarLink,
} from "./mapping";
import {
  buildAuthorizationUrl,
  createOAuthState,
  createPkceChallenge,
  createPkceVerifier,
  hashOAuthState,
  hasRequiredScope,
  parseGrantedScopes,
  safeIntegrationRedirect,
} from "./oauth";
import { hashSafeCalendarSnapshot, safeRemoteSnapshot } from "./safe-event";

const encryptionKey = Buffer.alloc(32, 9).toString("base64url");
const gatewaySecret = "calendar-gateway-test-secret-value-32";

beforeEach(() => {
  Object.assign(process.env, {
    GOOGLE_CALENDAR_API_BASE_URL: "https://www.googleapis.com/calendar/v3",
    GOOGLE_CALENDAR_ASSIGNMENT_BLOCK_MINUTES: "15",
    GOOGLE_CALENDAR_AUTH_URL: "https://accounts.google.com/o/oauth2/v2/auth",
    GOOGLE_CALENDAR_DEFAULT_EXAM_DURATION_MINUTES: "120",
    GOOGLE_CALENDAR_NAME: "AkademikZihin",
    GOOGLE_CALENDAR_REQUEST_TIMEOUT_MS: "15000",
    GOOGLE_CALENDAR_TIMEZONE: "Europe/Istanbul",
    GOOGLE_CALENDAR_TOKEN_URL: "https://oauth2.googleapis.com/token",
    GOOGLE_CLIENT_ID: "mock-google-client-id",
    GOOGLE_CLIENT_SECRET: "mock-google-client-secret",
    GOOGLE_OAUTH_REDIRECT_URI: "http://localhost:3000/api/integrations/google-calendar/callback",
    GOOGLE_OAUTH_SCOPES: "https://www.googleapis.com/auth/calendar.app.created",
    GOOGLE_OAUTH_STATE_TTL_SECONDS: "600",
    GOOGLE_TOKEN_ENCRYPTION_KEY: encryptionKey,
    GOOGLE_TOKEN_ENCRYPTION_KEY_VERSION: "1",
    N8N_CALENDAR_GATEWAY_JWT_AUDIENCE: "akademikzihin-calendar-gateway",
    N8N_CALENDAR_GATEWAY_JWT_ISSUER: "akademikzihin-n8n",
    N8N_CALENDAR_GATEWAY_JWT_SECRET: gatewaySecret,
    N8N_CALENDAR_GATEWAY_JWT_TTL_SECONDS: "60",
  });
  resetGoogleCalendarEnvironmentForTests();
});

describe("OAuth state ve PKCE", () => {
  it("öngörülemez state üretir ve yalnız SHA-256 hash saklanmasına uygun çıktı verir", () => {
    const first = createOAuthState();
    const second = createOAuthState();
    expect(first).not.toBe(second);
    expect(hashOAuthState(first)).toMatch(/^[a-f0-9]{64}$/);
    expect(hashOAuthState(first)).not.toContain(first);
  });

  it("S256 challenge üretir", () => {
    const verifier = createPkceVerifier();
    expect(verifier.length).toBeGreaterThanOrEqual(43);
    expect(createPkceChallenge(verifier)).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("authorization URL'yi offline access, minimum scope ve ilk consent ile kurar", () => {
    const url = buildAuthorizationUrl({
      challenge: "x".repeat(43),
      firstConnection: true,
      state: "s",
    });
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("include_granted_scopes")).toBe("true");
    expect(url.searchParams.get("prompt")).toBe("consent");
    expect(url.searchParams.get("scope")).toBe(
      "https://www.googleapis.com/auth/calendar.app.created",
    );
    expect(
      buildAuthorizationUrl({
        challenge: "x".repeat(43),
        firstConnection: false,
        state: "s",
      }).searchParams.has("prompt"),
    ).toBe(false);
  });

  it("uygunluk iznini yalnız açık kullanıcı eyleminde ve tam calendar kapsamı olmadan ister", () => {
    const url = buildAuthorizationUrl({
      challenge: "x".repeat(43),
      firstConnection: false,
      purpose: "availability",
      state: "s",
    });
    const scopes = url.searchParams.get("scope")?.split(" ") ?? [];
    expect(scopes).toContain("https://www.googleapis.com/auth/calendar.app.created");
    expect(scopes).toContain("https://www.googleapis.com/auth/calendar.freebusy");
    expect(scopes).toContain("https://www.googleapis.com/auth/calendar.calendarlist.readonly");
    expect(scopes).not.toContain("https://www.googleapis.com/auth/calendar");
    expect(url.searchParams.get("prompt")).toBe("consent");
  });

  it("open redirect girişlerini allowlist dışına çıkarmaz", () => {
    expect(safeIntegrationRedirect("/assignments?status=pending")).toBe(
      "/assignments?status=pending",
    );
    expect(safeIntegrationRedirect("//evil.example/path")).toBe("/settings/integrations");
    expect(safeIntegrationRedirect("https://evil.example")).toBe("/settings/integrations");
    expect(safeIntegrationRedirect("/admin")).toBe("/settings/integrations");
  });

  it("scope listesini normalize eder ve minimum kapsamı doğrular", () => {
    const scopes = parseGrantedScopes(
      "https://www.googleapis.com/auth/calendar.app.created https://www.googleapis.com/auth/calendar.app.created",
    );
    expect(scopes).toHaveLength(1);
    expect(hasRequiredScope(scopes)).toBe(true);
    expect(hasRequiredScope(["https://www.googleapis.com/auth/calendar.readonly"])).toBe(false);
  });
});

describe("AES-256-GCM token envelope", () => {
  it("encrypt/decrypt yapar ve aynı plaintext için farklı ciphertext üretir", () => {
    const first = encryptSecret("refresh-token-fixture", "user:connection:refresh");
    const second = encryptSecret("refresh-token-fixture", "user:connection:refresh");
    expect(encryptedEnvelopeSchema.safeParse(first).success).toBe(true);
    expect(first.ciphertext).not.toBe(second.ciphertext);
    expect(decryptSecret(first, "user:connection:refresh")).toBe("refresh-token-fixture");
  });

  it("yanlış associated data, ciphertext ve authentication tag'i reddeder", () => {
    const envelope = encryptSecret("secret", "correct-aad");
    const mutateFirstCharacter = (value: string) =>
      `${value.startsWith("A") ? "B" : "A"}${value.slice(1)}`;
    expect(() => decryptSecret(envelope, "wrong-aad")).toThrow("TOKEN_DECRYPTION_FAILED");
    expect(() =>
      decryptSecret(
        { ...envelope, ciphertext: mutateFirstCharacter(envelope.ciphertext) },
        "correct-aad",
      ),
    ).toThrow("TOKEN_DECRYPTION_FAILED");
    expect(() =>
      decryptSecret({ ...envelope, tag: mutateFirstCharacter(envelope.tag) }, "correct-aad"),
    ).toThrow("TOKEN_DECRYPTION_FAILED");
  });

  it("yanlış key'i reddeder", () => {
    const envelope = encryptSecret("secret", "aad");
    process.env.GOOGLE_TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 3).toString("base64url");
    resetGoogleCalendarEnvironmentForTests();
    expect(() => decryptSecret(envelope, "aad")).toThrow("TOKEN_DECRYPTION_FAILED");
  });
});

describe("event mapping ve idempotency", () => {
  const options = {
    appUrl: "http://localhost:3000",
    assignmentMinutes: 15,
    examMinutes: 120,
    timeZone: "Europe/Istanbul",
  };

  it("ödevi transparent 15 dakikalık event'e dönüştürür", () => {
    const event = mapCalendarEntity(
      {
        courseName: "Matematik",
        dueAt: "2026-07-20T12:00:00.000Z",
        id: "10000000-0000-4000-8000-000000000001",
        priority: "high",
        status: "pending",
        title: "Problem seti",
        type: "assignment",
        userId: "00000000-0000-4000-8000-000000000001",
      },
      options,
    );
    expect(event.summary).toBe("Teslim: Problem seti");
    expect(event.transparency).toBe("transparent");
    expect(new Date(event.end.dateTime).getTime() - new Date(event.start.dateTime).getTime()).toBe(
      15 * 60_000,
    );
  });

  it("sınavı opaque 120 dakikalık event'e dönüştürür", () => {
    const event = mapCalendarEntity(
      {
        courseName: "Fizik",
        examAt: "2026-08-01T06:00:00.000Z",
        examType: "final",
        id: "10000000-0000-4000-8000-000000000002",
        location: "A-101",
        targetGrade: 85,
        title: "Final",
        type: "exam",
        userId: "00000000-0000-4000-8000-000000000001",
      },
      options,
    );
    expect(event.summary).toBe("Sınav: Final");
    expect(event.location).toBe("A-101");
    expect(new Date(event.end.dateTime).getTime() - new Date(event.start.dateTime).getTime()).toBe(
      120 * 60_000,
    );
  });

  it("onaylı çalışma görevini kendi zaman aralığıyla opaque event'e dönüştürür", () => {
    const event = mapCalendarEntity(
      {
        courseName: "Fizik",
        id: "10000000-0000-4000-8000-000000000004",
        scheduledEnd: "2026-08-01T08:45:00.000Z",
        scheduledStart: "2026-08-01T08:00:00.000Z",
        status: "planned",
        title: "Final tekrar",
        type: "study_task",
        userId: "00000000-0000-4000-8000-000000000001",
      },
      options,
    );
    expect(event.summary).toBe("Çalışma: Final tekrar");
    expect(event.transparency).toBe("opaque");
    expect(new Date(event.end.dateTime).getTime() - new Date(event.start.dateTime).getTime()).toBe(
      45 * 60_000,
    );
  });

  it("ders başlangıcını haftanın gününe hizalar ve UTC UNTIL üretir", () => {
    const event = mapCalendarEntity(
      {
        courseName: "Algoritmalar",
        dayOfWeek: 1,
        endDate: "2026-10-30",
        endTime: "11:00:00",
        id: "10000000-0000-4000-8000-000000000003",
        location: null,
        startDate: "2026-09-02",
        startTime: "09:00:00",
        title: "Algoritmalar",
        type: "course_schedule",
        userId: "00000000-0000-4000-8000-000000000001",
      },
      options,
    );
    expect(event.start.dateTime.startsWith("2026-09-07T09:00:00")).toBe(true);
    expect(event.recurrence?.[0]).toMatch(/^RRULE:FREQ=WEEKLY;BYDAY=MO;UNTIL=\d{8}T\d{6}Z$/);
    expect(event.start.timeZone).toBe("Europe/Istanbul");
  });

  it("deterministik provider ID, event hash ve job key üretir", () => {
    const id = deterministicGoogleEventId(
      "00000000-0000-4000-8000-000000000001",
      "exam",
      "10000000-0000-4000-8000-000000000002",
    );
    expect(id).toMatch(/^[0-9a-v]{52}$/);
    expect(id).toBe(
      deterministicGoogleEventId(
        "00000000-0000-4000-8000-000000000001",
        "exam",
        "10000000-0000-4000-8000-000000000002",
      ),
    );
    const event = mapCalendarEntity(
      {
        courseName: "Fizik",
        examAt: "2026-08-01T06:00:00.000Z",
        examType: "final",
        id: "10000000-0000-4000-8000-000000000002",
        location: null,
        targetGrade: null,
        title: "Final",
        type: "exam",
        userId: "00000000-0000-4000-8000-000000000001",
      },
      options,
    );
    const hash = hashCalendarEvent(event);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(
      calendarJobIdempotencyKey("upsert", "exam", "10000000-0000-4000-8000-000000000002", hash),
    ).toContain(hash);
  });

  it("exponential backoff'u sınırlar ve deterministik jitter ekler", () => {
    expect(retryDelaySeconds(2, "job-a")).toBe(retryDelaySeconds(2, "job-a"));
    expect(retryDelaySeconds(5, "job-a")).toBeGreaterThan(retryDelaySeconds(1, "job-a"));
    expect(retryDelaySeconds(20, "job-a")).toBeLessThanOrEqual(4_500);
  });

  it("yalnız güvenilir Google Calendar HTTPS linklerini kabul eder", () => {
    expect(safeGoogleCalendarLink("https://calendar.google.com/calendar/event?eid=x")).toContain(
      "calendar.google.com",
    );
    expect(safeGoogleCalendarLink("https://www.google.com/calendar/event?eid=x")).toContain(
      "www.google.com",
    );
    expect(safeGoogleCalendarLink("http://calendar.google.com/event")).toBeNull();
    expect(safeGoogleCalendarLink("https://evil.example/calendar/event")).toBeNull();
  });
});

describe("gateway güvenliği ve hata eşleme", () => {
  it("issuer, audience, expiry, subject ve request ID eşleşen JWT'yi kabul eder", async () => {
    const jobId = "10000000-0000-4000-8000-000000000001";
    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({ workflow: "calendar.outbound" })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("akademikzihin-n8n")
      .setAudience("akademikzihin-calendar-gateway")
      .setSubject(jobId)
      .setJti(jobId)
      .setIssuedAt(now)
      .setExpirationTime(now + 60)
      .sign(Buffer.from(gatewaySecret));
    await expect(
      verifyCalendarGatewayRequest({ authorization: `Bearer ${token}`, jobId, requestId: jobId }),
    ).resolves.toMatchObject({ requestId: jobId });
    await expect(
      verifyCalendarGatewayRequest({
        authorization: `Bearer ${token}`,
        jobId,
        requestId: "20000000-0000-4000-8000-000000000002",
      }),
    ).rejects.toThrow();
    const wrongWorkflow = await new SignJWT({ workflow: "calendar.inbound" })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("akademikzihin-n8n")
      .setAudience("akademikzihin-calendar-gateway")
      .setSubject(jobId)
      .setJti(jobId)
      .setIssuedAt(now)
      .setExpirationTime(now + 60)
      .sign(Buffer.from(gatewaySecret));
    await expect(
      verifyCalendarGatewayRequest({
        authorization: `Bearer ${wrongWorkflow}`,
        jobId,
        requestId: jobId,
      }),
    ).rejects.toThrow();
    const overlongToken = await new SignJWT({ workflow: "calendar.outbound" })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("akademikzihin-n8n")
      .setAudience("akademikzihin-calendar-gateway")
      .setSubject(jobId)
      .setJti(jobId)
      .setIssuedAt(now)
      .setExpirationTime(now + 61)
      .sign(Buffer.from(gatewaySecret));
    await expect(
      verifyCalendarGatewayRequest({
        authorization: `Bearer ${overlongToken}`,
        jobId,
        requestId: jobId,
      }),
    ).rejects.toThrow();
  });

  it("412 conflict, 429 ve 503 retry davranışını ayırır", () => {
    expect(mapGoogleStatus(412).code).toBe("GOOGLE_CONFLICT");
    expect(mapGoogleStatus(412).retryable).toBe(false);
    expect(mapGoogleStatus(429).retryable).toBe(true);
    expect(mapGoogleStatus(503).retryable).toBe(true);
    expect(mapGoogleStatus(403).retryable).toBe(false);
    expect(mapGoogleStatus(410).code).toBe("GOOGLE_SYNC_TOKEN_EXPIRED");
  });

  it("inbound workflow JWT'sini doğru subject ve workflow claim'iyle sınırlar", async () => {
    const subject = "10000000-0000-4000-8000-000000000001";
    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({ workflow: "calendar.inbound" })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("akademikzihin-n8n")
      .setAudience("akademikzihin-calendar-gateway")
      .setSubject(subject)
      .setJti(subject)
      .setIssuedAt(now)
      .setExpirationTime(now + 60)
      .sign(Buffer.from(gatewaySecret));
    await expect(
      verifyCalendarWorkflowRequest({
        authorization: `Bearer ${token}`,
        requestId: subject,
        subject,
        workflow: "calendar.inbound",
      }),
    ).resolves.toMatchObject({ requestId: subject });
  });

  it("token ve Authorization değerlerini hata metninden temizler", () => {
    const source =
      'refresh_token="fixture-secret" Authorization: Bearer abc.def.ghi client_secret=hidden';
    const redacted = redactSecrets(source);
    expect(redacted).not.toContain("fixture-secret");
    expect(redacted).not.toContain("abc.def.ghi");
    expect(redacted).not.toContain("hidden");
  });
});

describe("incremental list ve güvenli event sürümü", () => {
  it("syncToken sayfalarında showDeleted/singleEvents parametrelerini sabit tutar", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          items: [],
          nextSyncToken: "sync-final",
        }),
        { headers: { "Content-Type": "application/json" }, status: 200 },
      ),
    );
    const response = await new GoogleCalendarClient("access", fetchMock).listEvents("calendar", {
      maxResults: 50,
      pageToken: "page-2",
      syncToken: "sync-1",
    });
    expect(response.nextSyncToken).toBe("sync-final");
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.searchParams.get("syncToken")).toBe("sync-1");
    expect(url.searchParams.get("pageToken")).toBe("page-2");
    expect(url.searchParams.get("showDeleted")).toBe("true");
    expect(url.searchParams.get("singleEvents")).toBe("false");
    expect(url.searchParams.has("timeMin")).toBe(false);
  });

  it("yalnız güvenli assignment alanlarını normalize edip deterministik hash üretir", () => {
    const snapshot = safeRemoteSnapshot("assignment", {
      etag: '"etag"',
      id: "event-1",
      location: "saklanmamalı",
      start: { dateTime: "2026-07-20T12:00:00.000Z" },
      summary: "Teslim: Problem seti",
    });
    expect(snapshot).toEqual({
      location: null,
      startAt: "2026-07-20T12:00:00.000Z",
      title: "Problem seti",
    });
    expect(hashSafeCalendarSnapshot("assignment", snapshot!)).toMatch(/^[a-f0-9]{64}$/u);
  });
});
