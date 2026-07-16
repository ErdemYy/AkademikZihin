import { z } from "zod";

export const emailAttachmentSchema = z
  .object({
    contentSha256: z.string().regex(/^[a-f0-9]{64}$/),
    declaredMimeType: z.string().min(1).max(200),
    detectedMimeType: z.string().min(1).max(200),
    fileName: z.string().min(1).max(255),
    fileSize: z
      .number()
      .int()
      .positive()
      .max(25 * 1024 * 1024),
    providerAttachmentId: z.string().min(1).max(512).optional(),
  })
  .strict();

export const emailMessageSchema = z
  .object({
    attachments: z.array(emailAttachmentSchema).max(25),
    html: z.string().max(2_000_000).optional(),
    providerMessageId: z.string().min(1).max(512),
    providerThreadId: z.string().min(1).max(512).optional(),
    receivedAt: z.iso.datetime({ offset: true }),
    senderAddress: z.email(),
    senderName: z.string().min(1).max(300).optional(),
    subject: z.string().min(1).max(500),
    text: z.string().max(2_000_000).optional(),
  })
  .strict();
export type EmailMessage = z.infer<typeof emailMessageSchema>;

export interface EmailPage {
  readonly messages: readonly { id: string; threadId?: string }[];
  readonly nextPageToken?: string;
}

export interface EmailProvider {
  connect(): Promise<{ accountEmail: string; grantedScopes: readonly string[] }>;
  disconnect(): Promise<void>;
  getAttachments(message: EmailMessage): Promise<EmailMessage["attachments"]>;
  getMessage(id: string): Promise<EmailMessage>;
  listMessages(input: { after: Date; pageSize: number; pageToken?: string }): Promise<EmailPage>;
  refreshAuthorization(): Promise<void>;
}
