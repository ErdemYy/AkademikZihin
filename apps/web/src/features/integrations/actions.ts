"use server";

import { automationRequestIdSchema } from "@akademikzihin/validation";

import { errorState } from "@/lib/action-state";
import { AutomationClientError, createPingRequest, sendPingRequest } from "@/lib/automation";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

import type { IntegrationActionState } from "./state";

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
