// @vitest-environment node

import { createServer } from "node:http";

import { SignJWT } from "jose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { verifyNotificationWorkflowRequest } from "./auth";
import { isNotificationTypeEnabled, retryDelaySeconds } from "./dispatcher";
import { decryptPushToken, encryptPushToken } from "./encryption";
import { resetNotificationEnvironmentForTests } from "./env";
import { FcmHttpV1Provider, HttpEmailProvider, NotificationProviderError } from "./providers";
import { escapeHtml, isInQuietHours, renderNotificationEmail } from "./templates";

let baseUrl = "";
const server = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  const input = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as {
    message?: { token?: string };
    subject?: string;
  };
  const scenario = input.subject ?? input.message?.token ?? "success";
  if (scenario === "timeout") {
    setTimeout(() => {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(request.url?.includes("/email/") ? '{"id":"late"}' : '{"name":"late"}');
    }, 750);
    return;
  }
  if (scenario === "quota") {
    response.writeHead(429, { "Content-Type": "application/json" });
    response.end('{"error":"quota"}');
    return;
  }
  if (scenario === "server-error") {
    response.writeHead(503, { "Content-Type": "application/json" });
    response.end('{"error":"unavailable"}');
    return;
  }
  if (scenario === "invalid") {
    response.writeHead(404, { "Content-Type": "application/json" });
    response.end('{"error":{"details":[{"errorCode":"UNREGISTERED"}]}}');
    return;
  }
  response.writeHead(200, { "Content-Type": "application/json" });
  response.end(request.url?.includes("/email/") ? '{"id":"email-1"}' : '{"name":"push-1"}');
});

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("TEST_SERVER_ADDRESS_MISSING");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
});

beforeEach(() => {
  Object.assign(process.env, {
    EMAIL_API_BASE_URL: `${baseUrl}/email/`,
    EMAIL_FROM: "bildirim@example.test",
    EMAIL_PROVIDER: "mock",
    EMAIL_PROVIDER_API_KEY: "mock-email-api-key-value",
    FCM_API_BASE_URL: `${baseUrl}/fcm/v1/`,
    FCM_PROVIDER: "mock",
    FIREBASE_CLIENT_EMAIL: "firebase@example.test",
    FIREBASE_PRIVATE_KEY: "mock-private-key-not-a-real-secret",
    FIREBASE_PROJECT_ID: "mock-project",
    FIREBASE_TOKEN_URL: `${baseUrl}/oauth/token`,
    N8N_NOTIFICATION_GATEWAY_JWT_AUDIENCE: "akademikzihin-notification-gateway",
    N8N_NOTIFICATION_GATEWAY_JWT_ISSUER: "akademikzihin-n8n",
    N8N_NOTIFICATION_GATEWAY_JWT_SECRET: "notification-gateway-test-secret-value-32",
    N8N_NOTIFICATION_GATEWAY_JWT_TTL_SECONDS: "60",
    NOTIFICATION_REQUEST_TIMEOUT_MS: "10000",
    NOTIFICATION_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64url"),
    NOTIFICATION_TOKEN_ENCRYPTION_KEY_VERSION: "1",
  });
  resetNotificationEnvironmentForTests();
});

describe("bildirim sağlayıcıları", () => {
  it("mock e-posta success, 429, 5xx ve timeout sonuçlarını ayırır", async () => {
    const provider = new HttpEmailProvider();
    await expect(
      provider.sendEmail({ html: "<p>x</p>", subject: "success", text: "x", to: "a@example.test" }),
    ).resolves.toEqual({ messageId: "email-1" });
    for (const [subject, code] of [
      ["quota", "NOTIFICATION_RATE_LIMITED"],
      ["server-error", "NOTIFICATION_PROVIDER_UNAVAILABLE"],
      ["timeout", "NOTIFICATION_PROVIDER_TIMEOUT"],
    ] as const) {
      if (subject === "timeout") {
        process.env.NOTIFICATION_REQUEST_TIMEOUT_MS = "100";
        resetNotificationEnvironmentForTests();
      }
      await expect(
        provider.sendEmail({ html: "<p>x</p>", subject, text: "x", to: "a@example.test" }),
      ).rejects.toMatchObject({ code, retryable: true });
      process.env.NOTIFICATION_REQUEST_TIMEOUT_MS = "10000";
      resetNotificationEnvironmentForTests();
    }
  });

  it("mock FCM success, invalid token, 429, 5xx ve timeout sonuçlarını ayırır", async () => {
    const provider = new FcmHttpV1Provider();
    const send = (token: string) => provider.sendPush({ body: "b", data: {}, title: "t", token });
    await expect(send("success")).resolves.toEqual({ messageId: "push-1" });
    await expect(send("invalid")).rejects.toMatchObject({
      code: "PUSH_TOKEN_INVALID",
      invalidDestination: true,
      retryable: false,
    });
    await expect(send("quota")).rejects.toMatchObject({ retryable: true });
    await expect(send("server-error")).rejects.toBeInstanceOf(NotificationProviderError);
    process.env.NOTIFICATION_REQUEST_TIMEOUT_MS = "100";
    resetNotificationEnvironmentForTests();
    await expect(send("timeout")).rejects.toMatchObject({ code: "NOTIFICATION_PROVIDER_TIMEOUT" });
  });
});

describe("güvenlik, tercihler ve zamanlama", () => {
  it("push tokenını A256GCM ile şifreleyip AAD olmadan açmaz", () => {
    const hash = "a".repeat(64);
    const envelope = encryptPushToken("mock-fcm-token", hash);
    expect(JSON.stringify(envelope)).not.toContain("mock-fcm-token");
    expect(decryptPushToken(envelope, hash)).toBe("mock-fcm-token");
    expect(() => decryptPushToken(envelope, "b".repeat(64))).toThrow(
      "PUSH_TOKEN_DECRYPTION_FAILED",
    );
  });

  it("HTML içeriğini escape eder ve düz metin alternatifi üretir", () => {
    expect(escapeHtml('<script>alert("x")</script>')).not.toContain("<script>");
    const rendered = renderNotificationEmail({
      body: "Ödev <b>hazır</b>",
      scheduledAt: new Date("2026-07-15T09:00:00Z"),
      timezone: "Europe/Istanbul",
      title: "Günlük özet",
    });
    expect(rendered.html).toContain("&lt;b&gt;hazır&lt;/b&gt;");
    expect(rendered.text).toContain("Ödev <b>hazır</b>");
  });

  it("geceyi aşan sessiz saatleri ve exponential backoff'u uygular", () => {
    expect(
      isInQuietHours(new Date("2026-07-15T21:30:00Z"), "Europe/Istanbul", "23:00", "08:00"),
    ).toBe(true);
    expect(
      isInQuietHours(new Date("2026-07-15T10:00:00Z"), "Europe/Istanbul", "23:00", "08:00"),
    ).toBe(false);
    expect([1, 2, 3].map(retryDelaySeconds)).toEqual([30, 60, 120]);
  });

  it("bildirim türü kapalıysa gönderime izin vermez", () => {
    const preferences = {
      assignment_reminders_enabled: false,
      daily_summary_enabled: true,
      evening_summary_enabled: true,
      exam_reminders_enabled: true,
    } as Parameters<typeof isNotificationTypeEnabled>[1];
    expect(isNotificationTypeEnabled("assignment_reminder", preferences)).toBe(false);
    expect(isNotificationTypeEnabled("daily_summary", preferences)).toBe(true);
  });

  it("n8n JWT subject, workflow, request id ve kısa TTL iddialarını doğrular", async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({ workflow: "notification.dispatch" })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("akademikzihin-n8n")
      .setAudience("akademikzihin-notification-gateway")
      .setSubject("batch")
      .setJti("request-1")
      .setIssuedAt(now)
      .setExpirationTime(now + 60)
      .sign(Buffer.from("notification-gateway-test-secret-value-32"));
    await expect(
      verifyNotificationWorkflowRequest({
        authorization: `Bearer ${token}`,
        requestId: "request-1",
        subject: "batch",
        workflow: "notification.dispatch",
      }),
    ).resolves.toMatchObject({ requestId: "request-1" });
    await expect(
      verifyNotificationWorkflowRequest({
        authorization: `Bearer ${token}`,
        requestId: "wrong",
        subject: "batch",
        workflow: "notification.dispatch",
      }),
    ).rejects.toThrow();
  });
});
