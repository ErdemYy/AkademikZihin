import type { ActionState } from "@/lib/action-state";

export interface IntegrationActionState extends ActionState {
  readonly requestId: string | null;
  readonly testedAt: string | null;
}

export const INITIAL_INTEGRATION_ACTION_STATE: IntegrationActionState = {
  fieldErrors: {},
  message: "",
  requestId: null,
  status: "idle",
  testedAt: null,
};

export interface TelegramIntegrationActionState extends ActionState {
  readonly deepLink: string | null;
  readonly expiresAt: string | null;
}

export const INITIAL_TELEGRAM_INTEGRATION_ACTION_STATE: TelegramIntegrationActionState = {
  deepLink: null,
  expiresAt: null,
  fieldErrors: {},
  message: "",
  status: "idle",
};
