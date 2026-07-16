import "server-only";

import { createHash } from "node:crypto";

import { z } from "zod";

import { getAcademicEmailEnvironment } from "./env";
import { type EmailMessage, emailMessageSchema, type EmailPage, type EmailProvider } from "./types";

const decodeBase64Url = (value: string): string =>
  Buffer.from(value.replaceAll("-", "+").replaceAll("_", "/"), "base64").toString("utf8");

const header = (headers: readonly { name?: string; value?: string }[], name: string) =>
  headers.find((item) => item.name?.toLowerCase() === name.toLowerCase())?.value ?? "";

const bodyText = (part: GmailPart): { html?: string; text?: string } => {
  const own = part.body?.data ? decodeBase64Url(part.body.data) : "";
  if (part.mimeType === "text/plain" && own) return { text: own };
  if (part.mimeType === "text/html" && own) return { html: own };
  return (part.parts ?? []).reduce(
    (accumulator, child) => ({ ...accumulator, ...bodyText(child) }),
    {} as { html?: string; text?: string },
  );
};

interface GmailPart {
  body?: { attachmentId?: string; data?: string; size?: number };
  filename?: string;
  headers?: Array<{ name?: string; value?: string }>;
  mimeType?: string;
  parts?: GmailPart[];
}

const gmailListSchema = z.object({
  messages: z.array(z.object({ id: z.string(), threadId: z.string().optional() })).default([]),
  nextPageToken: z.string().optional(),
});
const gmailMessageSchema = z.object({
  id: z.string(),
  internalDate: z.string(),
  payload: z.custom<GmailPart>(),
  threadId: z.string().optional(),
});
const gmailProfileSchema = z.object({ emailAddress: z.email() });

export class GmailEmailProvider implements EmailProvider {
  public constructor(
    private accessToken: string,
    private readonly fetchImplementation: typeof fetch = fetch,
  ) {}

  private async request(path: string, retry = 0): Promise<unknown> {
    const environment = getAcademicEmailEnvironment();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), environment.EMAIL_REQUEST_TIMEOUT_MS);
    try {
      const response = await this.fetchImplementation(
        new URL(path, `${environment.EMAIL_GMAIL_API_BASE_URL}/`),
        {
          headers: { Accept: "application/json", Authorization: `Bearer ${this.accessToken}` },
          signal: controller.signal,
        },
      );
      if ((response.status === 429 || response.status >= 500) && retry < 2) {
        const retryAfter = Math.min(Number(response.headers.get("retry-after") ?? 0), 1);
        if (retryAfter > 0) await new Promise((resolve) => setTimeout(resolve, retryAfter * 1_000));
        return this.request(path, retry + 1);
      }
      if (response.status === 401) throw new Error("EMAIL_REAUTHORIZATION_REQUIRED");
      if (!response.ok) throw new Error("EMAIL_PROVIDER_UNAVAILABLE");
      return response.json();
    } finally {
      clearTimeout(timeout);
    }
  }

  public async connect() {
    const profile = gmailProfileSchema.parse(await this.request("users/me/profile"));
    return {
      accountEmail: profile.emailAddress,
      grantedScopes: ["https://www.googleapis.com/auth/gmail.readonly"],
    };
  }
  public async disconnect() {}
  public getAttachments(message: EmailMessage) {
    return Promise.resolve(message.attachments);
  }
  public async getMessage(id: string): Promise<EmailMessage> {
    const value = gmailMessageSchema.parse(
      await this.request(`users/me/messages/${encodeURIComponent(id)}?format=full`),
    );
    const headers = value.payload.headers ?? [];
    const sender = header(headers, "From");
    const address = sender.match(/<([^>]+)>/u)?.[1] ?? sender;
    const senderName = sender.includes("<") ? sender.split("<")[0]?.trim().replaceAll('"', "") : "";
    const content = bodyText(value.payload);
    const attachments = (value.payload.parts ?? [])
      .filter((part) => Boolean(part.filename && part.body?.attachmentId))
      .map((part) => ({
        contentSha256: createHash("sha256")
          .update(`${value.id}:${part.body?.attachmentId}`)
          .digest("hex"),
        declaredMimeType: part.mimeType ?? "application/octet-stream",
        detectedMimeType: part.mimeType ?? "application/octet-stream",
        fileName: part.filename!,
        fileSize: part.body?.size ?? 1,
        providerAttachmentId: part.body?.attachmentId,
      }));
    return emailMessageSchema.parse({
      attachments,
      ...content,
      providerMessageId: value.id,
      providerThreadId: value.threadId,
      receivedAt: new Date(Number(value.internalDate)).toISOString(),
      senderAddress: address,
      ...(senderName ? { senderName } : {}),
      subject: header(headers, "Subject") || "(Konu yok)",
    });
  }
  public async listMessages(input: {
    after: Date;
    pageSize: number;
    pageToken?: string;
  }): Promise<EmailPage> {
    const query = new URLSearchParams({
      includeSpamTrash: "false",
      maxResults: String(Math.min(input.pageSize, 100)),
      q: `after:${Math.floor(input.after.getTime() / 1_000)} -in:spam -in:trash -in:sent`,
      ...(input.pageToken ? { pageToken: input.pageToken } : {}),
    });
    const parsed = gmailListSchema.parse(await this.request(`users/me/messages?${query}`));
    return {
      messages: parsed.messages.map((message) => ({
        id: message.id,
        ...(message.threadId ? { threadId: message.threadId } : {}),
      })),
      ...(parsed.nextPageToken ? { nextPageToken: parsed.nextPageToken } : {}),
    };
  }
  public async refreshAuthorization() {
    if (!this.accessToken) throw new Error("EMAIL_REAUTHORIZATION_REQUIRED");
  }
}

export class MockEmailProvider implements EmailProvider {
  private readonly messages: EmailMessage[] = [
    emailMessageSchema.parse({
      attachments: [],
      providerMessageId: "mock-assignment-1",
      providerThreadId: "mock-thread-1",
      receivedAt: "2026-07-16T06:00:00.000Z",
      senderAddress: "teacher@example.edu",
      senderName: "Öğretim Üyesi",
      subject: "BLG301 Veritabanı ödevi",
      text: "BLG301 Veritabanı ödevi 2026-07-18 23:59 tarihinde teslim edilecek.",
    }),
    emailMessageSchema.parse({
      attachments: [],
      providerMessageId: "mock-exam-1",
      providerThreadId: "mock-thread-2",
      receivedAt: "2026-07-16T07:00:00.000Z",
      senderAddress: "faculty@example.edu",
      subject: "BLG301 sınav duyurusu",
      html: '<p>BLG301 sınavı 2026-07-22 10:00.</p><img src="https://tracker.invalid/pixel">',
    }),
  ];
  public connect() {
    return Promise.resolve({
      accountEmail: "student@example.test",
      grantedScopes: ["mock:academic-email:readonly"],
    });
  }
  public disconnect() {
    return Promise.resolve();
  }
  public getAttachments(message: EmailMessage) {
    return Promise.resolve(message.attachments);
  }
  public async getMessage(id: string) {
    const message = this.messages.find((item) => item.providerMessageId === id);
    if (!message) throw new Error("EMAIL_MESSAGE_NOT_FOUND");
    return message;
  }
  public listMessages(input: { pageSize: number; pageToken?: string }) {
    const offset = Number(input.pageToken ?? 0);
    const messages = this.messages.slice(offset, offset + input.pageSize);
    return Promise.resolve({
      messages: messages.map((item) => ({
        id: item.providerMessageId,
        ...(item.providerThreadId ? { threadId: item.providerThreadId } : {}),
      })),
      ...(offset + input.pageSize < this.messages.length
        ? { nextPageToken: String(offset + input.pageSize) }
        : {}),
    });
  }
  public refreshAuthorization() {
    return Promise.resolve();
  }
}
