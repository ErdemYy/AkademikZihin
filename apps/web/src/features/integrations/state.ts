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
