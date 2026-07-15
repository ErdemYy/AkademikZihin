import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

interface RecordedRequest {
  readonly body: unknown;
  readonly method: string;
  readonly path: string;
}

const readBody = async (request: IncomingMessage): Promise<unknown> => {
  request.setEncoding("utf8");
  let payload = "";
  for await (const chunk of request) {
    if (typeof chunk !== "string") throw new Error("MOCK_REQUEST_ENCODING_INVALID");
    payload += chunk;
  }
  if (payload.length === 0) return null;
  try {
    return JSON.parse(payload);
  } catch {
    return null;
  }
};

const json = (response: ServerResponse, status: number, body: unknown): void => {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
};

const assignmentDraft = {
  assignment: {
    description: "Bölüm 3 soruları",
    dueAt: "2026-07-17T15:00:00.000Z",
    priority: "high",
  },
  confidence: 0.96,
  courseQuery: "MAT101",
  exam: null,
  kind: "assignment",
  needsClarification: false,
  reasoningCode: "ok",
  schemaVersion: "1",
  title: "Lineer cebir ödevi",
};

const examDraft = {
  assignment: null,
  confidence: 0.94,
  courseQuery: "FIZ102",
  exam: { examAt: "2026-07-20T07:00:00.000Z", examType: "midterm", location: "B-204" },
  kind: "exam",
  needsClarification: false,
  reasoningCode: "ok",
  schemaVersion: "1",
  title: "Fizik ara sınavı",
};

const aiDraftFor = (body: unknown): unknown => {
  const request = body as {
    input?: Array<{ content?: Array<{ text?: string }>; role?: string }>;
  };
  const userText = request.input
    ?.find((item) => item.role === "user")
    ?.content?.find((item) => typeof item.text === "string")?.text;
  let message = userText ?? "";
  try {
    const parsed = JSON.parse(message) as { message?: string };
    message = parsed.message ?? message;
  } catch {
    // The mock also accepts a plain input string.
  }
  const source = message.toLocaleLowerCase("tr-TR");
  if (source.includes("invalid-schema")) return { invalid: true };
  if (source.includes("belirsiz-tarih"))
    return {
      ...assignmentDraft,
      assignment: { ...assignmentDraft.assignment, dueAt: null },
      needsClarification: true,
      reasoningCode: "ambiguous_datetime",
    };
  if (source.includes("ders-bulunamadi"))
    return {
      ...assignmentDraft,
      courseQuery: "YOK999",
      needsClarification: true,
      reasoningCode: "ambiguous_course",
    };
  if (source.includes("coklu-ders"))
    return {
      ...assignmentDraft,
      courseQuery: "Matematik",
      needsClarification: true,
      reasoningCode: "ambiguous_course",
    };
  if (source.includes("unknown-intent"))
    return {
      assignment: null,
      confidence: 0.1,
      courseQuery: null,
      exam: null,
      kind: "unknown",
      needsClarification: true,
      reasoningCode: "not_academic_task",
      schemaVersion: "1",
      title: null,
    };
  return source.includes("sinav") || source.includes("exam") ? examDraft : assignmentDraft;
};

export const createMockIntegrationServer = () => {
  const requests: RecordedRequest[] = [];
  const server = createServer((request, response) => {
    void (async () => {
      const url = new URL(request.url ?? "/", "http://127.0.0.1");
      const body = await readBody(request);
      const safePath = url.pathname.replace(/\/bot[^/]+\//, "/bot[REDACTED]/");
      requests.push({ body, method: request.method ?? "GET", path: safePath });
      const scenario = request.headers["x-mock-scenario"] ?? url.searchParams.get("scenario");
      if (scenario === "timeout") return;
      if (scenario === "429")
        return json(response, 429, {
          description: "Too Many Requests",
          ok: false,
          parameters: { retry_after: 1 },
        });
      if (scenario === "403") return json(response, 403, { description: "Forbidden", ok: false });
      if (url.pathname === "/__requests") return json(response, 200, requests);
      if (url.pathname === "/__reset") {
        requests.length = 0;
        return json(response, 200, { ok: true });
      }
      if (
        /\/bot[^/]+\/(getMe|setMyCommands|setWebhook|getWebhookInfo|sendMessage|editMessageText|answerCallbackQuery|deleteWebhook)$/.test(
          url.pathname,
        )
      ) {
        const method = url.pathname.split("/").at(-1);
        const result =
          method === "getMe"
            ? {
                id: 900000001,
                is_bot: true,
                first_name: "AkademikZihin Test",
                username: "AkademikZihinDevBot",
              }
            : method === "getWebhookInfo"
              ? {
                  allowed_updates: ["message", "callback_query"],
                  pending_update_count: 0,
                  url: "https://example.test/webhook",
                }
              : method === "sendMessage" || method === "editMessageText"
                ? {
                    chat: { id: 700000001, type: "private" },
                    date: 1_784_000_000,
                    message_id: 501,
                    text: "mock",
                  }
                : true;
        return json(response, 200, { ok: true, result });
      }
      if (url.pathname === "/v1/responses") {
        const serialized = JSON.stringify(body).toLocaleLowerCase("tr-TR");
        if (serialized.includes("ai-timeout")) return;
        if (serialized.includes("ai-rate-limit"))
          return json(response, 429, {
            error: { message: "rate limited", type: "rate_limit_error" },
          });
        if (serialized.includes("ai-refusal"))
          return json(response, 200, {
            output: [
              {
                content: [{ refusal: "mock refusal", type: "refusal" }],
                role: "assistant",
                type: "message",
              },
            ],
          });
        return json(response, 200, {
          id: "resp_mock_academic_task",
          model: "mock-structured-parser",
          output: [
            {
              content: [{ text: JSON.stringify(aiDraftFor(body)), type: "output_text" }],
              role: "assistant",
              type: "message",
            },
          ],
          usage: { input_tokens: 42, output_tokens: 36, total_tokens: 78 },
        });
      }
      return json(response, 404, { error: "not_found" });
    })().catch(() => {
      if (!response.headersSent) json(response, 500, { error: "mock_internal_error" });
      else response.end();
    });
  });
  return { requests, server };
};

if (process.argv[1]?.endsWith("mock-server.ts") || process.argv[1]?.endsWith("mock-server.js")) {
  const port = Number(process.env.MOCK_INTEGRATION_PORT ?? "4010");
  const host = process.env.MOCK_INTEGRATION_HOST ?? "127.0.0.1";
  const { server } = createMockIntegrationServer();
  server.listen(port, host, () => console.info(`Mock Telegram/OpenAI hazır: ${host}:${port}`));
}
