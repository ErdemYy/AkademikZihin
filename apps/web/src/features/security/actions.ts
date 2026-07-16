"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";

import { processDataExportRequest } from "@/lib/security/data-export";
import { recordSecurityEvent } from "@/lib/security/events";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

const passwordSchema = z.string().min(12).max(128);
const integrationSchema = z.object({
  connectionId: z.uuid().optional(),
  type: z.enum(["calendar", "email", "telegram"]),
});

export async function changePasswordAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  await enforceRateLimit({
    failMode: "closed",
    limit: 5,
    scope: "auth.password.change",
    userId: user.id,
    windowSeconds: 900,
  });
  const password = passwordSchema.parse(formData.get("password"));
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw new Error("PASSWORD_CHANGE_FAILED");
  await recordSecurityEvent({
    eventType: "session_revoked",
    metadata: { reason: "password_changed" },
    severity: "info",
    source: "security-settings",
    userId: user.id,
  });
  redirect("/settings/security?updated=password");
}

export async function globalSignOutAction() {
  const user = await requireAuthenticatedUser();
  await recordSecurityEvent({
    eventType: "session_revoked",
    metadata: { scope: "global" },
    source: "security-settings",
    userId: user.id,
  });
  const { error } = await (await createClient()).auth.signOut({ scope: "global" });
  if (error) throw new Error("GLOBAL_SIGN_OUT_FAILED");
  redirect("/auth/login?signedOut=global");
}

export async function revokeSecurityIntegrationAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const parsed = integrationSchema.parse({
    connectionId: String(formData.get("connection_id") ?? "") || undefined,
    type: formData.get("type"),
  });
  const supabase = await createClient();
  const result =
    parsed.type === "telegram"
      ? await supabase.rpc("revoke_telegram_connection")
      : parsed.type === "calendar"
        ? await supabase.rpc("revoke_google_calendar_connection", {
            p_connection_id: parsed.connectionId!,
          })
        : await supabase.rpc("revoke_email_connection", {
            p_connection_id: parsed.connectionId!,
          });
  if (result.error) throw result.error;
  await recordSecurityEvent({
    eventType: "integration_revoked",
    metadata: { integrationType: parsed.type },
    severity: "warning",
    source: "security-settings",
    userId: user.id,
  });
  redirect("/settings/security?updated=integration");
}

export async function requestDataExportAction() {
  const user = await requireAuthenticatedUser();
  await enforceRateLimit({
    failMode: "closed",
    limit: 2,
    scope: "privacy.export",
    userId: user.id,
    windowSeconds: 3600,
  });
  const { data, error } = await (
    await createClient()
  ).rpc("request_own_data_export", {
    p_format: "json",
  });
  if (error) throw error;
  await recordSecurityEvent({
    eventType: "account_export_requested",
    source: "security-settings",
    userId: user.id,
  });
  after(() => processDataExportRequest(data, user.id));
  redirect("/settings/security?updated=export");
}

export async function downloadDataExportAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const requestId = z.uuid().parse(formData.get("request_id"));
  const supabase = await createClient();
  const { data: request, error } = await supabase
    .from("data_export_requests")
    .select("storage_path,status,expires_at")
    .eq("id", requestId)
    .eq("user_id", user.id)
    .eq("status", "ready")
    .single();
  if (error || !request.storage_path || new Date(request.expires_at ?? 0) <= new Date())
    throw new Error("DATA_EXPORT_NOT_AVAILABLE");
  const admin = createAdminClient();
  const { data, error: signedError } = await admin.storage
    .from("user-exports")
    .createSignedUrl(request.storage_path, 300, { download: "akademikzihin-data.json" });
  if (signedError) throw signedError;
  await admin
    .from("data_export_requests")
    .update({ downloaded_at: new Date().toISOString(), status: "downloaded" })
    .eq("id", requestId)
    .eq("user_id", user.id);
  redirect(data.signedUrl);
}

export async function requestAccountDeletionAction() {
  const user = await requireAuthenticatedUser();
  await enforceRateLimit({
    failMode: "closed",
    limit: 3,
    scope: "privacy.delete.request",
    userId: user.id,
    windowSeconds: 3600,
  });
  const { error } = await (await createClient()).rpc("request_own_account_deletion");
  if (error) throw error;
  await recordSecurityEvent({
    eventType: "account_deletion_requested",
    metadata: { stage: "requested" },
    severity: "warning",
    source: "security-settings",
    userId: user.id,
  });
  redirect("/settings/security?updated=deletion-requested");
}

export async function confirmAccountDeletionAction(formData: FormData) {
  const user = await requireAuthenticatedUser();
  const password = z.string().min(1).max(128).parse(formData.get("password"));
  const requestId = z.uuid().parse(formData.get("request_id"));
  await enforceRateLimit({
    failMode: "closed",
    limit: 5,
    scope: "privacy.delete.confirm",
    userId: user.id,
    windowSeconds: 900,
  });
  if (!user.email) throw new Error("ACCOUNT_EMAIL_UNAVAILABLE");
  const supabase = await createClient();
  const { error: reauthError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password,
  });
  if (reauthError) {
    await recordSecurityEvent({
      eventType: "login_failure",
      metadata: { context: "account_deletion_reauthentication" },
      severity: "warning",
      source: "security-settings",
      userId: user.id,
    });
    throw new Error("RECENT_REAUTHENTICATION_REQUIRED");
  }
  const { error } = await supabase.rpc("confirm_own_account_deletion", {
    p_request_id: requestId,
  });
  if (error) throw error;
  await recordSecurityEvent({
    eventType: "account_deletion_requested",
    metadata: { stage: "confirmed", graceHours: 24 },
    severity: "high",
    source: "security-settings",
    userId: user.id,
  });
  await supabase.auth.signOut({ scope: "global" });
  redirect("/auth/login?accountDeletion=scheduled");
}
