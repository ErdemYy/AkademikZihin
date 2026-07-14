import type { ZodError } from "zod";

export type ActionStatus = "error" | "idle" | "success";

export interface ActionState {
  readonly fieldErrors: Readonly<Record<string, readonly string[]>>;
  readonly message: string;
  readonly status: ActionStatus;
}

export const INITIAL_ACTION_STATE: ActionState = {
  fieldErrors: {},
  message: "",
  status: "idle",
};

export const validationErrorState = (error: ZodError): ActionState => ({
  fieldErrors: error.flatten().fieldErrors,
  message: "Lütfen işaretli alanları kontrol edin.",
  status: "error",
});

export const errorState = (message: string): ActionState => ({
  fieldErrors: {},
  message,
  status: "error",
});

export const successState = (message: string): ActionState => ({
  fieldErrors: {},
  message,
  status: "success",
});
