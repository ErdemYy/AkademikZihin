"use client";

import {
  cloneElement,
  type ComponentProps,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { useFormStatus } from "react-dom";

import type { ActionState } from "@/lib/action-state";

interface FieldProps {
  readonly children: ReactNode;
  readonly error?: string | readonly string[] | undefined;
  readonly hint?: string | undefined;
  readonly id?: string | undefined;
  readonly label: string;
  readonly name?: string | undefined;
  readonly required?: boolean;
}

export function Field({ children, error, hint, id, label, name, required = false }: FieldProps) {
  const controlId = id ?? name ?? label.toLowerCase().replaceAll(" ", "-");
  const descriptionId = `${controlId}-description`;
  const message = Array.isArray(error) ? error[0] : error;
  const control = isValidElement(children)
    ? cloneElement(children as ReactElement<ComponentProps<"input">>, {
        "aria-describedby": message || hint ? descriptionId : undefined,
        "aria-invalid": message ? true : undefined,
        id: controlId,
      })
    : children;
  return (
    <div className="field">
      <label htmlFor={controlId}>
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      {control}
      {message ? (
        <p className="field-error" id={descriptionId} role="alert">
          {message}
        </p>
      ) : hint ? (
        <p className="field-hint" id={descriptionId}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export const TextInput = (props: ComponentProps<"input">) => <input {...props} />;
export const Textarea = (props: ComponentProps<"textarea">) => <textarea {...props} />;
export const SelectInput = (props: ComponentProps<"select">) => <select {...props} />;

export function SubmitButton({
  children,
  disabled = false,
  pendingLabel = "Kaydediliyor…",
}: {
  readonly children: ReactNode;
  readonly disabled?: boolean;
  readonly pendingLabel?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button className="button" disabled={disabled || pending} type="submit">
      {pending ? pendingLabel : children}
    </button>
  );
}

export function FormMessage({
  message,
  state,
  status,
}: {
  readonly message?: string | undefined;
  readonly state?: ActionState | undefined;
  readonly status?: string | undefined;
}) {
  const text = state?.message ?? message ?? "";
  const kind = state?.status ?? status ?? "idle";
  return text ? (
    <p aria-live="polite" className={`form-message form-message-${kind}`} role="status">
      {text}
    </p>
  ) : null;
}
