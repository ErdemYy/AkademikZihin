"use client";

import { useId, useRef } from "react";

import { SubmitButton } from "./form-controls";

interface ConfirmationDialogProps {
  readonly action: (formData: FormData) => Promise<void>;
  readonly confirmLabel?: string;
  readonly description: string;
  readonly fields?: Readonly<Record<string, string>>;
  readonly hiddenFields?: Readonly<Record<string, string>>;
  readonly title: string;
  readonly tone?: "danger" | "neutral";
  readonly triggerLabel?: string;
}

export function ConfirmationDialog({
  action,
  confirmLabel = "Onayla",
  description,
  fields,
  hiddenFields,
  title,
  tone = "neutral",
  triggerLabel,
}: ConfirmationDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const values = fields ?? hiddenFields ?? {};
  return (
    <>
      <button
        className={tone === "danger" ? "button button-danger-ghost" : "button button-secondary"}
        onClick={() => dialogRef.current?.showModal()}
        type="button"
      >
        {triggerLabel ?? confirmLabel}
      </button>
      <dialog
        aria-labelledby={titleId}
        className="dialog"
        onCancel={() => dialogRef.current?.close()}
        ref={dialogRef}
      >
        <form action={action} className="dialog-content">
          <h2 id={titleId}>{title}</h2>
          <p>{description}</p>
          {Object.entries(values).map(([name, value]) => (
            <input key={name} name={name} type="hidden" value={value} />
          ))}
          <div className="dialog-actions">
            <button
              className="button button-secondary"
              onClick={() => dialogRef.current?.close()}
              type="button"
            >
              Vazgeç
            </button>
            <SubmitButton pendingLabel="İşleniyor…">{confirmLabel}</SubmitButton>
          </div>
        </form>
      </dialog>
    </>
  );
}
