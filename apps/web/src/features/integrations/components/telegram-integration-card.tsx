"use client";

import { useActionState } from "react";

import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { FormMessage, SubmitButton } from "@/components/ui/form-controls";

import {
  confirmTelegramConnection,
  issueTelegramLink,
  rejectTelegramConnection,
  revokeTelegramConnection,
} from "../actions";
import { INITIAL_TELEGRAM_INTEGRATION_ACTION_STATE } from "../state";

interface TelegramIntegrationCardProps {
  readonly connection: {
    readonly linkedAt: string | null;
    readonly status: "active" | "pending" | "revoked";
    readonly telegramDisplayName: string | null;
    readonly telegramUsername: string | null;
  } | null;
  readonly configured: boolean;
}

export function TelegramIntegrationCard({ connection, configured }: TelegramIntegrationCardProps) {
  const [state, action] = useActionState(
    issueTelegramLink,
    INITIAL_TELEGRAM_INTEGRATION_ACTION_STATE,
  );
  const isActive = connection?.status === "active";
  const isPending = connection?.status === "pending";

  return (
    <section className="panel" aria-labelledby="telegram-integration-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Mesajlaşma entegrasyonu</p>
          <h2 id="telegram-integration-title">Telegram Bot</h2>
          <p className="muted">
            Hesabınızı tek kullanımlık kodla eşleştirin. Bot yalnızca özel sohbetlerde çalışır ve
            ekleme işlemlerinden önce onay ister.
          </p>
        </div>
        <span className={`status-badge ${isActive ? "status-success" : isPending ? "" : ""}`}>
          {isActive
            ? "Bağlı"
            : isPending
              ? "Onay bekliyor"
              : configured
                ? "Bağlı değil"
                : "Yapılandırılmamış"}
        </span>
      </div>

      {connection && connection.status !== "revoked" ? (
        <dl className="inline-stats integration-details">
          <div>
            <dt>Telegram hesabı</dt>
            <dd>{connection.telegramDisplayName ?? "Telegram kullanıcısı"}</dd>
          </div>
          <div>
            <dt>Kullanıcı adı</dt>
            <dd>{connection.telegramUsername ? `@${connection.telegramUsername}` : "—"}</dd>
          </div>
        </dl>
      ) : null}

      {isPending ? (
        <div className="form-actions">
          <ConfirmationDialog
            action={confirmTelegramConnection}
            confirmLabel="Hesabı bağla"
            description="Telegram’da görünen bu hesabın size ait olduğunu onaylıyor musunuz?"
            title="Telegram bağlantısını onayla"
          />
          <ConfirmationDialog
            action={rejectTelegramConnection}
            confirmLabel="Bağlantıyı reddet"
            description="Bekleyen Telegram hesabı eşleştirmesi iptal edilecek."
            title="Bağlantıyı reddet"
            tone="danger"
          />
        </div>
      ) : isActive ? (
        <div className="form-actions">
          <ConfirmationDialog
            action={revokeTelegramConnection}
            confirmLabel="Bağlantıyı kaldır"
            description="Bot bu Telegram hesabından akademik verilerinize erişemeyecek."
            title="Telegram bağlantısını kaldır"
            tone="danger"
          />
        </div>
      ) : (
        <form action={action} className="form-grid">
          <div className="form-actions">
            <SubmitButton disabled={!configured}>Telegram’a bağlan</SubmitButton>
          </div>
          <FormMessage state={state} />
          {state.deepLink ? (
            <p>
              <a
                className="button button-secondary"
                href={state.deepLink}
                rel="noreferrer"
                target="_blank"
              >
                Telegram’da güvenli bağlantıyı aç
              </a>
              <span className="muted"> Bu bağlantı yalnızca bir kez kullanılabilir.</span>
            </p>
          ) : null}
        </form>
      )}
    </section>
  );
}
