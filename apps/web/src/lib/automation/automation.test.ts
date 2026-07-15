// @vitest-environment node

import { decodeProtectedHeader, jwtVerify } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { canonicalJson, createPayloadSha256 } from "./canonical";
import { sendPingRequest } from "./client";
import { resetAutomationEnvironmentForTests } from "./env";
import { AutomationClientError, mapAutomationHttpStatus, redactSensitiveValues } from "./errors";
import { createAutomationJwt } from "./jwt";
import { createPingRequest } from "./request";

const environment = {
  N8N_INTERNAL_BASE_URL: "http://127.0.0.1:5678",
  N8N_MAX_PAYLOAD_BYTES: "65536",
  N8N_REQUEST_TIMEOUT_MS: "10000",
  N8N_WEBHOOK_JWT_AUDIENCE: "akademikzihin-n8n",
  N8N_WEBHOOK_JWT_ISSUER: "akademikzihin-web",
  N8N_WEBHOOK_JWT_SECRET: "unit-test-secret-with-at-least-32-characters",
  N8N_WEBHOOK_JWT_TTL_SECONDS: "60",
  N8N_WEBHOOK_PATH_PREFIX: "/webhook",
};

describe("automation server katmanı", () => {
  beforeEach(() => {
    Object.assign(process.env, environment);
    resetAutomationEnvironmentForTests();
  });

  afterEach(() => {
    resetAutomationEnvironmentForTests();
    vi.restoreAllMocks();
  });

  it("canonical JSON anahtar sırasından etkilenmez ve SHA-256 deterministiktir", () => {
    expect(canonicalJson({ b: 2, a: { d: 4, c: 3 } })).toBe(
      canonicalJson({ a: { c: 3, d: 4 }, b: 2 }),
    );
    const first = createPayloadSha256({
      operation: "integration.ping",
      payload: { b: 2, a: 1 },
      schemaVersion: "1",
      userId: "00000000-0000-4000-8000-000000000001",
    });
    const second = createPayloadSha256({
      operation: "integration.ping",
      payload: { a: 1, b: 2 },
      schemaVersion: "1",
      userId: "00000000-0000-4000-8000-000000000001",
    });
    expect(first).toBe(second);
    expect(first).toMatch(/^[0-9a-f]{64}$/);
  });

  it("HS256 JWT gerekli claimleri ve 60 saniye TTL'yi taşır", async () => {
    const now = new Date("2026-07-15T06:00:00.000Z");
    const token = await createAutomationJwt(
      {
        operation: "integration.ping",
        requestId: "10000000-0000-4000-8000-000000000001",
        schemaVersion: "1",
        userId: "00000000-0000-4000-8000-000000000001",
      },
      now,
    );
    expect(decodeProtectedHeader(token).alg).toBe("HS256");
    const { payload } = await jwtVerify(
      token,
      Buffer.from(environment.N8N_WEBHOOK_JWT_SECRET, "utf8"),
      {
        algorithms: ["HS256"],
        audience: environment.N8N_WEBHOOK_JWT_AUDIENCE,
        issuer: environment.N8N_WEBHOOK_JWT_ISSUER,
        currentDate: now,
      },
    );
    expect(payload.sub).toBe("00000000-0000-4000-8000-000000000001");
    expect(payload.jti).toBe("10000000-0000-4000-8000-000000000001");
    expect(payload.exp! - payload.iat!).toBe(60);
    expect(payload.workflow).toBe("integration.ping");
  });

  it("request kimliklerini UUID üretir ve idempotency key kullanıcıya bağlar", () => {
    const request = createPingRequest(
      {
        locale: "tr-TR",
        logicalOperationId: "30000000-0000-4000-8000-000000000001",
        timezone: "Europe/Istanbul",
        userId: "00000000-0000-4000-8000-000000000001",
      },
      new Date("2026-07-15T06:00:00.000Z"),
    );
    expect(request.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(request.correlationId).toBe(request.requestId);
    expect(request.nonce).not.toBe(request.requestId);
    expect(request.idempotencyKey).toContain(request.user.id);
  });

  it("nested secret alanlarını maskeler ve uzun metni sınırlar", () => {
    const redacted = redactSensitiveValues({
      Authorization: "Bearer token",
      nested: [{ password: "hidden", safe: "x".repeat(600) }],
    }) as Record<string, unknown>;
    expect(redacted.Authorization).toBe("[REDACTED]");
    expect(JSON.stringify(redacted)).not.toContain("hidden");
    expect(JSON.stringify(redacted).length).toBeLessThan(600);
  });

  it("HTTP durumlarını güvenli hata kodlarına eşler", () => {
    expect(mapAutomationHttpStatus(401)).toBe("AUTOMATION_AUTH_FAILED");
    expect(mapAutomationHttpStatus(504)).toBe("AUTOMATION_TIMEOUT");
    expect(mapAutomationHttpStatus(418)).toBe("AUTOMATION_UNKNOWN_ERROR");
  });

  it("response şemasını ve request ID uyumunu doğrular", async () => {
    const request = createPingRequest({
      locale: "tr-TR",
      logicalOperationId: "30000000-0000-4000-8000-000000000001",
      timezone: "Europe/Istanbul",
      userId: "00000000-0000-4000-8000-000000000001",
    });
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          correlationId: request.correlationId,
          data: { pong: true, receivedAt: new Date().toISOString() },
          duplicate: false,
          executionId: null,
          ok: true,
          operation: request.operation,
          requestId: request.requestId,
          schemaVersion: "1",
        }),
        { headers: { "Content-Type": "application/json" }, status: 200 },
      ),
    );
    await expect(sendPingRequest(request, fetchMock)).resolves.toMatchObject({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: "/webhook/akademikzihin/v1/integration/ping" }),
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("geçersiz JSON ve ağ hatasını kullanıcı güvenli hataya dönüştürür", async () => {
    const request = createPingRequest({
      locale: "tr-TR",
      logicalOperationId: "30000000-0000-4000-8000-000000000001",
      timezone: "Europe/Istanbul",
      userId: "00000000-0000-4000-8000-000000000001",
    });
    await expect(
      sendPingRequest(request, vi.fn<typeof fetch>().mockResolvedValue(new Response("not-json"))),
    ).rejects.toMatchObject({ code: "AUTOMATION_RESPONSE_INVALID" });
    await expect(
      sendPingRequest(
        request,
        vi.fn<typeof fetch>().mockRejectedValue(new Error("secret raw error")),
      ),
    ).rejects.toEqual(expect.any(AutomationClientError));
  });
});
