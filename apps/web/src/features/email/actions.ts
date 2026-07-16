"use server";

import type { Json } from "@akademikzihin/shared-types";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { analyzeEmailProcessingJob, synchronizeEmailConnection } from "@/lib/email/service";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

const uuid = z.uuid();
const optionalInstant = (value: FormDataEntryValue | null) => {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) throw new Error("EMAIL_DATETIME_INVALID");
  return parsed.toISOString();
};
const extractionPayloadSchema = z
  .object({
    courseId: z.uuid().nullable().optional(),
    description: z.string().trim().max(10_000).optional(),
    dueAt: z.iso.datetime().nullable().optional(),
    examAt: z.iso.datetime().nullable().optional(),
    examType: z.string().trim().max(50).optional(),
    location: z.string().trim().max(200).optional(),
    title: z.string().trim().min(1).max(300),
  })
  .passthrough();

const refreshEmailPaths = () => {
  revalidatePath("/email");
  revalidatePath("/email/connections");
  revalidatePath("/email/inbox");
  revalidatePath("/email/extractions");
};

export async function connectMockEmailAction() {
  await requireAuthenticatedUser();
  const { error } = await (await createClient()).rpc("create_mock_email_connection");
  if (error) throw error;
  refreshEmailPaths();
}

export async function syncEmailConnectionAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  await enforceRateLimit({
    failMode: "closed",
    limit: 4,
    scope: "email.sync.manual",
    userId: user.id,
    windowSeconds: 60,
  });
  const connectionId = uuid.parse(formData.get("connection_id"));
  const { data: owned } = await (
    await createClient()
  )
    .from("email_connections")
    .select("id")
    .eq("id", connectionId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();
  if (!owned) throw new Error("EMAIL_CONNECTION_NOT_FOUND");
  await synchronizeEmailConnection(connectionId);
  const admin = createAdminClient();
  const { data: jobs } = await admin
    .from("email_processing_jobs")
    .select("id")
    .eq("user_id", user.id)
    .eq("status", "pending")
    .limit(50);
  for (const job of jobs ?? [])
    await analyzeEmailProcessingJob({
      jobId: job.id,
      userId: user.id,
      worker: `web:${crypto.randomUUID()}`,
    });
  refreshEmailPaths();
}

export async function revokeEmailConnectionAction(formData: FormData) {
  await requireAuthenticatedUser();
  const { error } = await (
    await createClient()
  ).rpc("revoke_email_connection", {
    p_connection_id: uuid.parse(formData.get("connection_id")),
  });
  if (error) throw error;
  refreshEmailPaths();
}

export async function saveEmailExtractionAction(formData: FormData) {
  await requireAuthenticatedUser();
  const id = uuid.parse(formData.get("extraction_id"));
  const payload = extractionPayloadSchema.parse({
    courseId: String(formData.get("course_id") ?? "") || null,
    description: String(formData.get("description") ?? ""),
    dueAt: optionalInstant(formData.get("due_at")),
    examAt: optionalInstant(formData.get("exam_at")),
    examType: String(formData.get("exam_type") ?? "") || undefined,
    location: String(formData.get("location") ?? ""),
    title: String(formData.get("title") ?? ""),
  });
  const { error } = await (
    await createClient()
  ).rpc("update_email_extraction", {
    p_extraction_id: id,
    p_parsed_payload: payload as Json,
  });
  if (error) throw error;
  revalidatePath(`/email/extractions/${id}`);
}

export async function confirmEmailExtractionAction(formData: FormData) {
  await requireAuthenticatedUser();
  const id = uuid.parse(formData.get("extraction_id"));
  const { error } = await (
    await createClient()
  ).rpc("confirm_email_extraction", {
    p_extraction_id: id,
  });
  if (error) throw error;
  refreshEmailPaths();
  revalidatePath("/assignments");
  revalidatePath("/exams");
  redirect(`/email/extractions/${id}`);
}

export async function rejectEmailExtractionAction(formData: FormData) {
  await requireAuthenticatedUser();
  const id = uuid.parse(formData.get("extraction_id"));
  const { error } = await (
    await createClient()
  ).rpc("reject_email_extraction", {
    p_extraction_id: id,
  });
  if (error) throw error;
  refreshEmailPaths();
  redirect("/email/extractions");
}
