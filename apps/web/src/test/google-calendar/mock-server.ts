import { createHash, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { pathToFileURL } from "node:url";

interface StoredEvent {
  body: Record<string, unknown>;
  deleted?: boolean;
  etag: string;
  id: string;
  sequence: number;
  updated: string;
}

interface StoredChannel {
  address: string;
  expiration: number;
  id: string;
  messageNumber: number;
  resourceId: string;
  token: string;
}

export interface MockGoogleRequest {
  readonly method: string;
  readonly path: string;
  readonly scenario: string;
  readonly status: number;
}

const readBody = async (request: IncomingMessage): Promise<string> => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
};

const json = (response: ServerResponse, status: number, value: unknown): void => {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(value));
};

const error = (response: ServerResponse, status: number, reason: string): void =>
  json(response, status, { error: { code: status, message: "Mock Google error", status: reason } });

export async function startMockGoogleServer(options: { host?: string; port?: number } = {}) {
  const requests: MockGoogleRequest[] = [];
  const authorizationCodes = new Map<string, { challenge: string; scope: string }>();
  const calendars = new Map<string, { id: string; summary: string; timeZone: string }>();
  const events = new Map<string, StoredEvent>();
  const channels = new Map<string, StoredChannel>();
  let changeSequence = 0;

  const server = createServer(async (request, response) => {
    const origin = `http://${request.headers.host ?? "127.0.0.1"}`;
    const url = new URL(request.url ?? "/", origin);
    const method = request.method ?? "GET";
    const scenario = String(request.headers["x-mock-google-scenario"] ?? "success");
    const record = (status: number) =>
      requests.push({ method, path: url.pathname, scenario, status });

    if (url.pathname === "/__mock/health") {
      record(200);
      return json(response, 200, { ok: true });
    }
    if (url.pathname === "/__mock/requests") {
      record(200);
      return json(response, 200, requests);
    }
    if (url.pathname === "/__mock/reset" && method === "POST") {
      requests.length = 0;
      calendars.clear();
      events.clear();
      channels.clear();
      changeSequence = 0;
      record(204);
      response.writeHead(204);
      return response.end();
    }

    if (url.pathname === "/__mock/remote-event" && method === "POST") {
      const body = JSON.parse(await readBody(request)) as {
        calendarId: string;
        event: Record<string, unknown> & { id: string; status?: string };
      };
      const key = `${body.calendarId}:${body.event.id}`;
      const previous = events.get(key);
      changeSequence += 1;
      events.set(key, {
        body: body.event,
        deleted: body.event.status === "cancelled",
        etag: `"etag-${changeSequence + 1}"`,
        id: body.event.id,
        sequence: changeSequence,
        updated: new Date().toISOString(),
      });
      record(previous ? 200 : 201);
      return json(response, previous ? 200 : 201, { ok: true });
    }

    if (url.pathname === "/__mock/push" && method === "POST") {
      const body = JSON.parse(await readBody(request)) as {
        channelId: string;
        messageNumber?: number;
      };
      const channel = channels.get(body.channelId);
      if (!channel) {
        record(404);
        return error(response, 404, "CHANNEL_NOT_FOUND");
      }
      const messageNumber = body.messageNumber ?? channel.messageNumber + 1;
      channel.messageNumber = Math.max(channel.messageNumber, messageNumber);
      const pushed = await fetch(channel.address, {
        headers: {
          "X-Goog-Channel-Expiration": new Date(channel.expiration).toUTCString(),
          "X-Goog-Channel-Id": channel.id,
          "X-Goog-Channel-Token": channel.token,
          "X-Goog-Message-Number": String(messageNumber),
          "X-Goog-Resource-Id": channel.resourceId,
          "X-Goog-Resource-State": "exists",
        },
        method: "POST",
      });
      record(200);
      return json(response, 200, { status: pushed.status });
    }

    if (scenario === "timeout") return;
    const forcedStatus = { unauthorized: 401, forbidden: 403, quota: 429, transient: 503 }[
      scenario
    ];
    if (forcedStatus) {
      record(forcedStatus);
      return error(response, forcedStatus, scenario.toUpperCase());
    }

    if (url.pathname === "/oauth/authorize" && method === "GET") {
      const redirectUri = url.searchParams.get("redirect_uri");
      const state = url.searchParams.get("state");
      const challenge = url.searchParams.get("code_challenge");
      const scope = url.searchParams.get("scope");
      if (!redirectUri || !state || !challenge || !scope) {
        record(400);
        return error(response, 400, "INVALID_OAUTH_REQUEST");
      }
      const code = randomUUID();
      authorizationCodes.set(code, { challenge, scope });
      const redirect = new URL(redirectUri);
      redirect.searchParams.set("code", code);
      redirect.searchParams.set("state", state);
      record(302);
      response.writeHead(302, { Location: redirect.toString() });
      return response.end();
    }

    if (url.pathname === "/token" && method === "POST") {
      const body = new URLSearchParams(await readBody(request));
      if (body.get("grant_type") === "authorization_code") {
        const code = body.get("code") ?? "";
        const verifier = body.get("code_verifier") ?? "";
        const issued = authorizationCodes.get(code);
        const challenge = createHash("sha256").update(verifier, "ascii").digest("base64url");
        if (!issued || issued.challenge !== challenge) {
          record(400);
          return json(response, 400, { error: "invalid_grant" });
        }
        authorizationCodes.delete(code);
        record(200);
        return json(response, 200, {
          access_token: "mock-access-token",
          expires_in: 3600,
          refresh_token: "mock-refresh-token",
          scope: issued.scope,
          token_type: "Bearer",
        });
      }
      if (body.get("grant_type") === "refresh_token") {
        if (scenario === "invalid-grant") {
          record(400);
          return json(response, 400, { error: "invalid_grant" });
        }
        record(200);
        return json(response, 200, {
          access_token: "mock-access-token-refreshed",
          expires_in: 3600,
          ...(scenario === "token-rotation" ? { refresh_token: "mock-refresh-token-rotated" } : {}),
          scope: "https://www.googleapis.com/auth/calendar.app.created",
          token_type: "Bearer",
        });
      }
      record(400);
      return json(response, 400, { error: "unsupported_grant_type" });
    }

    if (!request.headers.authorization?.startsWith("Bearer ")) {
      record(401);
      return error(response, 401, "UNAUTHORIZED");
    }

    if (url.pathname === "/calendar/v3/users/me/calendarList" && method === "GET") {
      const items = [...calendars.values()].map((calendar) => ({
        accessRole: "owner",
        id: calendar.id,
        summary: calendar.summary,
      }));
      record(200);
      return json(response, 200, { items });
    }

    if (url.pathname === "/calendar/v3/freeBusy" && method === "POST") {
      const body = JSON.parse(await readBody(request)) as {
        items: { id: string }[];
        timeMax: string;
        timeMin: string;
      };
      const calendarsResponse = Object.fromEntries(
        body.items.map(({ id }) => [
          id,
          {
            busy: [
              {
                end: new Date(Date.parse(body.timeMin) + 60 * 60_000).toISOString(),
                start: new Date(Date.parse(body.timeMin) + 30 * 60_000).toISOString(),
              },
            ],
          },
        ]),
      );
      record(200);
      return json(response, 200, { calendars: calendarsResponse });
    }

    if (url.pathname === "/calendar/v3/channels/stop" && method === "POST") {
      const body = JSON.parse(await readBody(request)) as { id: string; resourceId: string };
      const channel = channels.get(body.id);
      if (channel?.resourceId === body.resourceId) channels.delete(body.id);
      record(204);
      response.writeHead(204);
      return response.end();
    }

    if (url.pathname === "/calendar/v3/calendars" && method === "POST") {
      const body = JSON.parse(await readBody(request)) as { summary: string; timeZone: string };
      const id = `calendar-${randomUUID()}@group.calendar.google.com`;
      const calendar = { id, summary: body.summary, timeZone: body.timeZone };
      calendars.set(id, calendar);
      record(200);
      return json(response, 200, calendar);
    }

    const calendarMatch = /^\/calendar\/v3\/calendars\/([^/]+)$/u.exec(url.pathname);
    if (calendarMatch) {
      const calendarId = decodeURIComponent(calendarMatch[1]!);
      if (!calendars.has(calendarId)) {
        record(404);
        return error(response, 404, "NOT_FOUND");
      }
      if (method === "GET") {
        record(200);
        return json(response, 200, calendars.get(calendarId));
      }
      if (method === "DELETE") {
        calendars.delete(calendarId);
        for (const key of events.keys()) if (key.startsWith(`${calendarId}:`)) events.delete(key);
        record(204);
        response.writeHead(204);
        return response.end();
      }
    }

    const watchMatch = /^\/calendar\/v3\/calendars\/([^/]+)\/events\/watch$/u.exec(url.pathname);
    if (watchMatch && method === "POST") {
      const calendarId = decodeURIComponent(watchMatch[1]!);
      if (!calendars.has(calendarId)) {
        record(404);
        return error(response, 404, "NOT_FOUND");
      }
      const body = JSON.parse(await readBody(request)) as {
        address: string;
        expiration: number;
        id: string;
        token: string;
      };
      const resourceId = `resource-${randomUUID()}`;
      channels.set(body.id, { ...body, messageNumber: 0, resourceId });
      record(200);
      return json(response, 200, {
        expiration: String(body.expiration),
        id: body.id,
        resourceId,
      });
    }

    const eventsMatch = /^\/calendar\/v3\/calendars\/([^/]+)\/events(?:\/([^/]+))?$/u.exec(
      url.pathname,
    );
    if (eventsMatch) {
      const calendarId = decodeURIComponent(eventsMatch[1]!);
      const pathEventId = eventsMatch[2] ? decodeURIComponent(eventsMatch[2]) : null;
      if (!calendars.has(calendarId)) {
        record(404);
        return error(response, 404, "NOT_FOUND");
      }
      if (method === "POST") {
        const body = JSON.parse(await readBody(request)) as Record<string, unknown> & {
          id?: string;
        };
        const id = body.id ?? randomUUID();
        const key = `${calendarId}:${id}`;
        if (events.has(key)) {
          record(409);
          return error(response, 409, "DUPLICATE");
        }
        changeSequence += 1;
        const stored = {
          body,
          etag: '"etag-1"',
          id,
          sequence: changeSequence,
          updated: new Date().toISOString(),
        };
        events.set(key, stored);
        if (scenario === "insert-response-loss") {
          record(200);
          return request.socket.destroy();
        }
        record(200);
        return json(response, 200, {
          etag: stored.etag,
          htmlLink: `https://calendar.google.com/calendar/event?eid=${id}`,
          iCalUID: `${id}@google.com`,
          id,
          updated: stored.updated,
        });
      }
      if (!pathEventId) {
        if (method === "GET") {
          const syncToken = url.searchParams.get("syncToken");
          if (syncToken === "expired" || syncToken === "sync-expired") {
            record(410);
            return error(response, 410, "GONE");
          }
          const since = syncToken?.startsWith("sync-") ? Number(syncToken.slice(5)) : 0;
          const all = [...events.entries()]
            .filter(([key, event]) => key.startsWith(`${calendarId}:`) && event.sequence > since)
            .map(([, event]) => ({
              ...event.body,
              etag: event.etag,
              htmlLink: `https://calendar.google.com/calendar/event?eid=${event.id}`,
              iCalUID: `${event.id}@google.com`,
              id: event.id,
              ...(event.deleted ? { status: "cancelled" } : {}),
              updated: event.updated,
            }));
          const offset = Number(url.searchParams.get("pageToken") ?? 0);
          const maximum = Number(url.searchParams.get("maxResults") ?? 250);
          const items = all.slice(offset, offset + maximum);
          const nextOffset = offset + items.length;
          record(200);
          return json(response, 200, {
            items,
            ...(nextOffset < all.length
              ? { nextPageToken: String(nextOffset) }
              : { nextSyncToken: `sync-${changeSequence}` }),
          });
        }
        record(400);
        return error(response, 400, "EVENT_ID_REQUIRED");
      }
      const key = `${calendarId}:${pathEventId}`;
      const stored = events.get(key);
      if (!stored || stored.deleted) {
        record(404);
        return error(response, 404, "NOT_FOUND");
      }
      if (method === "GET") {
        record(200);
        return json(response, 200, {
          ...stored.body,
          etag: stored.etag,
          htmlLink: `https://calendar.google.com/calendar/event?eid=${stored.id}`,
          iCalUID: `${stored.id}@google.com`,
          id: stored.id,
          updated: stored.updated,
        });
      }
      if (scenario === "etag-conflict" || request.headers["if-match"] !== stored.etag) {
        record(412);
        return error(response, 412, "PRECONDITION_FAILED");
      }
      if (method === "PUT") {
        stored.body = JSON.parse(await readBody(request)) as Record<string, unknown>;
        stored.etag = '"etag-2"';
        changeSequence += 1;
        stored.sequence = changeSequence;
        stored.updated = new Date().toISOString();
        record(200);
        return json(response, 200, {
          etag: stored.etag,
          htmlLink: `https://calendar.google.com/calendar/event?eid=${stored.id}`,
          iCalUID: `${stored.id}@google.com`,
          id: stored.id,
          updated: stored.updated,
        });
      }
      if (method === "DELETE") {
        changeSequence += 1;
        stored.deleted = true;
        stored.sequence = changeSequence;
        stored.updated = new Date().toISOString();
        record(204);
        response.writeHead(204);
        return response.end();
      }
    }

    record(404);
    return error(response, 404, "NOT_FOUND");
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port ?? 0, options.host ?? "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Mock Google address unavailable");
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((value) => (value ? reject(value) : resolve())),
      ),
    requests,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.MOCK_GOOGLE_PORT ?? "4020");
  const host = process.env.MOCK_GOOGLE_HOST ?? "127.0.0.1";
  void startMockGoogleServer({ host, port })
    .then((mock) => process.stdout.write(`Mock Google Calendar hazır: ${mock.baseUrl}\n`))
    .catch(() => {
      process.stderr.write("Mock Google Calendar başlatılamadı.\n");
      process.exitCode = 1;
    });
}
