import "server-only";

import type { Json } from "@akademikzihin/shared-types";
import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin";

import { analyzeAcademicEmail } from "./analyzer";
import { getAcademicEmailEnvironment } from "./env";
import { GmailEmailProvider, MockEmailProvider } from "./providers";
import { normalizeEmailText } from "./sanitize";
import type { EmailProvider } from "./types";
import { loadEmailAccessToken } from "./vault";

const claimedJobSchema = z.object({
  emailMessageId: z.uuid(),
  sanitizedText: z.string().nullable(),
});

const matchesRule = (
  rule: { sender_pattern: string; subject_pattern: string | null },
  sender: string,
  subject: string,
) =>
  sender.toLowerCase().includes(rule.sender_pattern.toLowerCase()) &&
  (!rule.subject_pattern || subject.toLowerCase().includes(rule.subject_pattern.toLowerCase()));

const providerFor = async (connection: {
  id: string;
  provider: string;
  user_id: string;
}): Promise<EmailProvider> => {
  if (connection.provider === "mock") return new MockEmailProvider();
  if (connection.provider === "gmail")
    return new GmailEmailProvider(await loadEmailAccessToken(connection.id, connection.user_id));
  throw new Error("EMAIL_PROVIDER_NOT_CONFIGURED");
};

export const synchronizeEmailConnection = async (connectionId: string) => {
  const admin = createAdminClient();
  const { data: connection, error } = await admin
    .from("email_connections")
    .select("id,user_id,provider,status,initial_sync_after")
    .eq("id", connectionId)
    .single();
  if (error || connection.status !== "active") throw new Error("EMAIL_CONNECTION_NOT_ACTIVE");
  const provider = await providerFor(connection);
  const environment = getAcademicEmailEnvironment();
  const { data: rules } = await admin
    .from("email_sender_rules")
    .select("sender_pattern,subject_pattern,action")
    .eq("user_id", connection.user_id)
    .eq("is_active", true);
  const allowRules = (rules ?? []).filter((rule) => rule.action !== "ignore");
  const ignoredRules = (rules ?? []).filter((rule) => rule.action === "ignore");
  const configuredAfter = new Date(
    Date.now() - environment.EMAIL_INITIAL_SYNC_DAYS * 24 * 60 * 60 * 1_000,
  );
  const connectionAfter = new Date(connection.initial_sync_after);
  const after =
    configuredAfter.getTime() > connectionAfter.getTime() ? configuredAfter : connectionAfter;
  let pageToken: string | undefined;
  let processed = 0;
  for (let page = 0; page < environment.EMAIL_SYNC_MAX_PAGES; page += 1) {
    const result = await provider.listMessages({
      after,
      pageSize: environment.EMAIL_PAGE_SIZE,
      ...(pageToken ? { pageToken } : {}),
    });
    for (const summary of result.messages) {
      const message = await provider.getMessage(summary.id);
      if (
        ignoredRules.some((rule) => matchesRule(rule, message.senderAddress, message.subject)) ||
        (allowRules.length > 0 &&
          !allowRules.some((rule) => matchesRule(rule, message.senderAddress, message.subject)))
      )
        continue;
      const normalized = normalizeEmailText({
        ...(message.html ? { html: message.html } : {}),
        ...(message.text ? { text: message.text } : {}),
      });
      if (!normalized.sanitizedText) continue;
      const { error: ingestError } = await admin.rpc("ingest_email_message", {
        p_attachments: message.attachments as unknown as Json,
        p_connection_id: connection.id,
        p_content_sha256: normalized.contentSha256,
        p_provider_message_id: message.providerMessageId,
        p_provider_thread_id: message.providerThreadId ?? "",
        p_received_at: message.receivedAt,
        p_safe_excerpt: normalized.safeExcerpt,
        p_sanitized_text: normalized.sanitizedText,
        p_sender_address: message.senderAddress,
        p_sender_name: message.senderName ?? "",
        p_subject: message.subject,
        p_verified_user_id: connection.user_id,
      });
      if (ingestError) throw ingestError;
      processed += 1;
    }
    pageToken = result.nextPageToken;
    if (!pageToken) break;
  }
  return { processed };
};

export const analyzeEmailProcessingJob = async (input: {
  jobId: string;
  userId: string;
  worker: string;
}) => {
  const admin = createAdminClient();
  const { data: claimed, error } = await admin.rpc("claim_email_processing_job", {
    p_job_id: input.jobId,
    p_verified_user_id: input.userId,
    p_worker: input.worker,
  });
  if (error || !claimed) throw new Error("EMAIL_JOB_NOT_CLAIMABLE");
  const job = claimedJobSchema.parse(claimed);
  try {
    const [{ data: courses }, { data: message }] = await Promise.all([
      admin
        .from("courses")
        .select("id,name,code")
        .eq("user_id", input.userId)
        .eq("is_active", true),
      admin
        .from("email_messages")
        .select("subject")
        .eq("id", job.emailMessageId)
        .eq("user_id", input.userId)
        .single(),
    ]);
    const extraction = analyzeAcademicEmail(
      `${message?.subject ?? ""}\n${job.sanitizedText ?? ""}`,
      (courses ?? []).map((course) => ({ ...course, code: course.code ?? "" })),
    );
    const { data: extractionId, error: completionError } = await admin.rpc(
      "complete_email_processing_job",
      {
        p_confidence: extraction.confidence,
        p_extraction_type: extraction.extractionType,
        p_job_id: input.jobId,
        p_parsed_payload: extraction.parsedPayload as Json,
        p_source_excerpt: extraction.sourceExcerpt,
        p_status: extraction.status,
        p_verified_user_id: input.userId,
        p_worker: input.worker,
      },
    );
    if (completionError) throw completionError;
    return { extractionId };
  } catch (cause) {
    await admin.rpc("fail_email_processing_job", {
      p_error_code: cause instanceof Error ? cause.message : "EMAIL_ANALYSIS_FAILED",
      p_job_id: input.jobId,
      p_retry_after_seconds: 60,
      p_verified_user_id: input.userId,
      p_worker: input.worker,
    });
    throw cause;
  }
};
