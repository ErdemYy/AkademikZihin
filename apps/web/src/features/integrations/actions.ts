"use server";

import { automationRequestIdSchema } from "@akademikzihin/validation";
import { revalidatePath } from "next/cache";

import { errorState } from "@/lib/action-state";
import { AutomationClientError, createPingRequest, sendPingRequest } from "@/lib/automation";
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
    await requireAuthenticatedUser();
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
