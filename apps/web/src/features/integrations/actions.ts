"use server";

import { automationRequestIdSchema } from "@akademikzihin/validation";
import { revalidatePath } from "next/cache";

import { errorState } from "@/lib/action-state";
import { AutomationClientError, createPingRequest, sendPingRequest } from "@/lib/automation";
import { GoogleCalendarClient } from "@/lib/google-calendar/client";
import { refreshCalendarFreeBusy } from "@/lib/google-calendar/freebusy";
import { getGoogleAccessToken } from "@/lib/google-calendar/token-vault";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import {
  createTelegramDeepLink,
  getTelegramBotUsername,
  issueTelegramLinkMaterial,
} from "@/lib/telegram/integration";

import type { IntegrationActionState, TelegramIntegrationActionState } from "./state";

export async function testN8nConnection(
  _state: IntegrationActionState,
  formData: FormData,
): Promise<IntegrationActionState> {
  const logicalOperationId = automationRequestIdSchema.safeParse(
    formData.get("logicalOperationId"),
  );
  if (!logicalOperationId.success) {
    return {
      ...errorState("İstek bilgileri geçersiz."),
      requestId: null,
      testedAt: new Date().toISOString(),
    };
  }

  try {
    const user = await requireAuthenticatedUser();
    const supabase = await createClient();
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("locale, timezone")
      .eq("id", user.id)
      .single();
    if (error) throw error;

    const request = createPingRequest({
      locale: profile.locale,
      logicalOperationId: logicalOperationId.data,
      timezone: profile.timezone,
      userId: user.id,
    });
    const response = await sendPingRequest(request);

    return {
      fieldErrors: {},
      message: response.duplicate
        ? "Bağlantı daha önce doğrulandı; güvenli önceki sonuç kullanıldı."
        : "n8n otomasyon motoruyla güvenli bağlantı kuruldu.",
      requestId: response.requestId,
      status: "success",
      testedAt: response.data.receivedAt,
    };
  } catch (error) {
    const message =
      error instanceof AutomationClientError ? error.message : "Otomasyon işlemi tamamlanamadı.";
    return {
      ...errorState(message),
      requestId: error instanceof AutomationClientError ? (error.requestId ?? null) : null,
      testedAt: new Date().toISOString(),
    };
  }
}

const telegramErrorState = (message: string): TelegramIntegrationActionState => ({
  deepLink: null,
  expiresAt: null,
  fieldErrors: {},
  message,
  status: "error",
});

export async function issueTelegramLink(
  _state: TelegramIntegrationActionState,
): Promise<TelegramIntegrationActionState> {
  void _state;
  try {
    const user = await requireAuthenticatedUser();
    await enforceRateLimit({
      failMode: "closed",
      limit: 5,
      scope: "telegram.link",
      userId: user.id,
      windowSeconds: 300,
    });
    const username = getTelegramBotUsername();
    if (!username)
      return telegramErrorState("Telegram bot kullanıcı adı sunucuda yapılandırılmamış.");
    const material = issueTelegramLinkMaterial();
    const supabase = await createClient();
    const { error } = await supabase.rpc("issue_telegram_link_token", {
      p_expires_at: material.expiresAt,
      p_token_hash: material.tokenHash,
    });
    if (error) throw error;
    revalidatePath("/settings/integrations");
    return {
      deepLink: createTelegramDeepLink(username, material.token),
      expiresAt: material.expiresAt,
      fieldErrors: {},
      message: "Tek kullanımlık bağlantı hazır. Süresi dolmadan Telegram’da açın.",
      status: "success",
    };
  } catch {
    return telegramErrorState("Telegram bağlantı kodu oluşturulamadı.");
  }
}

const changeTelegramConnection = async (
  rpc: "confirm_telegram_connection" | "reject_telegram_connection" | "revoke_telegram_connection",
): Promise<void> => {
  await requireAuthenticatedUser();
  const supabase = await createClient();
  const { error } = await supabase.rpc(rpc);
  if (error) throw error;
  revalidatePath("/settings/integrations");
  revalidatePath("/settings");
};

export async function confirmTelegramConnection(): Promise<void> {
  await changeTelegramConnection("confirm_telegram_connection");
}

export async function rejectTelegramConnection(): Promise<void> {
  await changeTelegramConnection("reject_telegram_connection");
}

export async function revokeTelegramConnection(): Promise<void> {
  await changeTelegramConnection("revoke_telegram_connection");
}

export async function resyncGoogleCalendar(): Promise<void> {
  const user = await requireAuthenticatedUser();
  const supabase = await createClient();
  const [{ data: assignments }, { data: exams }, { data: schedules }] = await Promise.all([
    supabase
      .from("assignments")
      .select("id")
      .eq("user_id", user.id)
      .not("due_at", "is", null)
      .neq("status", "cancelled"),
    supabase.from("exams").select("id").eq("user_id", user.id),
    supabase.from("course_schedules").select("id").eq("user_id", user.id),
  ]);
  for (const [entityType, rows] of [
    ["assignment", assignments],
    ["exam", exams],
    ["course_schedule", schedules],
  ] as const) {
    for (const row of rows ?? []) {
      const { error } = await supabase.rpc("retry_calendar_entity", {
        p_entity_id: row.id,
        p_entity_type: entityType,
      });
      if (error) throw error;
    }
  }
  revalidatePath("/settings/integrations");
  revalidatePath("/assignments");
  revalidatePath("/exams");
  revalidatePath("/schedule");
}

export async function requestCalendarInboundSyncAction(formData: FormData): Promise<void> {
  await requireAuthenticatedUser();
  const connectionId = automationRequestIdSchema.parse(formData.get("connectionId"));
  const forceFull = formData.get("mode") === "full";
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_calendar_inbound_sync", {
    p_connection_id: connectionId,
    p_force_full: forceFull,
  });
  if (error) throw error;
  revalidatePath("/settings/integrations");
}

export async function refreshCalendarAvailabilityAction(formData: FormData): Promise<void> {
  const user = await requireAuthenticatedUser();
  const connectionId = automationRequestIdSchema.parse(formData.get("connectionId"));
  const supabase = await createClient();
  const { data: connection, error } = await supabase
    .from("calendar_connections")
    .select("id")
    .eq("id", connectionId)
    .eq("user_id", user.id)
    .single();
  if (error) throw error;
  await refreshCalendarFreeBusy({ connectionId: connection.id, requestId: crypto.randomUUID() });
  revalidatePath("/settings/integrations");
}

export async function saveCalendarBusySourcesAction(formData: FormData): Promise<void> {
  await requireAuthenticatedUser();
  const connectionId = automationRequestIdSchema.parse(formData.get("connectionId"));
  const sourceIds = formData
    .getAll("sourceId")
    .map((value) => automationRequestIdSchema.parse(value));
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_calendar_busy_source_selection", {
    p_connection_id: connectionId,
    p_source_ids: sourceIds,
  });
  if (error) throw error;
  revalidatePath("/settings/integrations");
}

export async function revokeGoogleCalendarConnection(formData: FormData): Promise<void> {
  const user = await requireAuthenticatedUser();
  const connectionId = automationRequestIdSchema.parse(formData.get("connectionId"));
  const cleanup = formData.get("cleanup") === "calendar";
  const supabase = await createClient();
  const { data: connection, error } = await supabase
    .from("calendar_connections")
    .select("id, calendar_id, status")
    .eq("id", connectionId)
    .eq("user_id", user.id)
    .single();
  if (error) throw error;
  if (cleanup && connection.calendar_id && connection.status !== "revoked") {
    const accessToken = await getGoogleAccessToken(connection.id);
    await new GoogleCalendarClient(accessToken).deleteCalendar(connection.calendar_id);
  }
  const { error: revokeError } = await supabase.rpc("revoke_google_calendar_connection", {
    p_connection_id: connection.id,
  });
  if (revokeError) throw revokeError;
  revalidatePath("/settings/integrations");
  revalidatePath("/assignments");
  revalidatePath("/exams");
  revalidatePath("/schedule");
}
