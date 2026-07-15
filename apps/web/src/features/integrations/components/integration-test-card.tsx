"use client";

import { useActionState, useState } from "react";

import { FormMessage, SubmitButton } from "@/components/ui/form-controls";

import { testN8nConnection } from "../actions";
import { INITIAL_INTEGRATION_ACTION_STATE } from "../state";

const formatTestTime = (value: string | null): string => {
  if (!value) return "Henüz test edilmedi";
  return new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(new Date(value));
};

export function IntegrationTestCard() {
  const [state, action] = useActionState(testN8nConnection, INITIAL_INTEGRATION_ACTION_STATE);
  const [logicalOperationId] = useState(() => crypto.randomUUID());

  const statusLabel =
    state.status === "success"
      ? "Bağlı"
      : state.status === "error"
        ? "Bağlantı kurulamadı"
        : "Test edilmedi";

  return (
    <section className="panel" aria-labelledby="n8n-integration-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Geliştirme entegrasyonu</p>
          <h2 id="n8n-integration-title">n8n Otomasyon Motoru</h2>
          <p className="muted">
            Bağlantı tarayıcıdan değil, kimliği doğrulanmış sunucu katmanından sınanır.
          </p>
        </div>
        <span
          className={`status-badge ${state.status === "success" ? "status-success" : state.status === "error" ? "status-danger" : ""}`}
        >
          {statusLabel}
        </span>
      </div>
      <dl className="inline-stats integration-details">
        <div>
          <dt>Son test zamanı</dt>
          <dd>{formatTestTime(state.testedAt)}</dd>
        </div>
        <div>
          <dt>Request ID</dt>
          <dd>{state.requestId ?? "—"}</dd>
        </div>
      </dl>
      <form action={action} className="form-grid">
        <input name="logicalOperationId" type="hidden" value={logicalOperationId} />
        <div className="form-actions">
          <SubmitButton>Bağlantıyı test et</SubmitButton>
        </div>
        <FormMessage state={state} />
      </form>
    </section>
  );
}
