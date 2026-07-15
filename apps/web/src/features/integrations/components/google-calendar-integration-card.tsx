import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";

import { resyncGoogleCalendar, revokeGoogleCalendarConnection } from "../actions";

interface Props {
  readonly configured: boolean;
  readonly connection: {
    readonly calendarName: string | null;
    readonly connectedAt: string | null;
    readonly id: string;
    readonly lastSuccessfulSyncAt: string | null;
    readonly scopes: readonly string[];
    readonly status: string;
  } | null;
  readonly failedJobs: number;
  readonly feedback: string | null;
  readonly pendingJobs: number;
}

const statusLabel = (status: string | undefined, configured: boolean): string => {
  if (!configured) return "Yapılandırılmamış";
  if (status === "active") return "Bağlı";
  if (status === "pending") return "Bağlanıyor";
  if (status === "reauthorization_required") return "Yeniden yetkilendirme gerekiyor";
  if (status === "error") return "Senkronizasyon hatası";
  if (status === "revoked") return "Bağlantı kaldırıldı";
  return "Bağlı değil";
};

export function GoogleCalendarIntegrationCard({
  configured,
  connection,
  failedJobs,
  feedback,
  pendingJobs,
}: Props) {
  const active = connection?.status === "active";
  const needsReconnect = ["error", "reauthorization_required"].includes(connection?.status ?? "");
  return (
    <section className="panel" aria-labelledby="google-calendar-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Takvim entegrasyonu</p>
          <h2 id="google-calendar-title">Google Calendar</h2>
          <p className="muted">
            Ders, ödev ve sınavlar yalnız AkademikZihin’in oluşturduğu ayrı takvime gönderilir.
          </p>
        </div>
        <span className={`status-badge ${active ? "status-success" : ""}`}>
          {statusLabel(connection?.status, configured)}
        </span>
      </div>
      {feedback ? (
        <p
          role="status"
          className={`form-message ${feedback === "connected" ? "form-message-success" : "form-message-error"}`}
        >
          {feedback === "connected"
            ? "Google Calendar bağlantısı güvenli biçimde tamamlandı."
            : "Google Calendar bağlantısı tamamlanamadı; tekrar deneyebilirsiniz."}
        </p>
      ) : null}
      {connection ? (
        <dl className="inline-stats integration-details">
          <div>
            <dt>Takvim</dt>
            <dd>{connection.calendarName ?? "AkademikZihin"}</dd>
          </div>
          <div>
            <dt>Bağlantı</dt>
            <dd>
              {connection.connectedAt
                ? new Date(connection.connectedAt).toLocaleString("tr-TR")
                : "Bekliyor"}
            </dd>
          </div>
          <div>
            <dt>Son senkronizasyon</dt>
            <dd>
              {connection.lastSuccessfulSyncAt
                ? new Date(connection.lastSuccessfulSyncAt).toLocaleString("tr-TR")
                : "Henüz yok"}
            </dd>
          </div>
          <div>
            <dt>Bekleyen</dt>
            <dd>{pendingJobs}</dd>
          </div>
          <div>
            <dt>Başarısız</dt>
            <dd>{failedJobs}</dd>
          </div>
          <div>
            <dt>İzin</dt>
            <dd>
              {connection.scopes.includes("https://www.googleapis.com/auth/calendar.app.created")
                ? "Yalnız uygulama takvimi"
                : "Eksik izin"}
            </dd>
          </div>
        </dl>
      ) : null}
      <div className="form-actions">
        {!active ? (
          <a className="button button-primary" href="/api/integrations/google-calendar/start">
            {needsReconnect ? "Bağlantıyı yenile" : "Google Calendar’ı bağla"}
          </a>
        ) : (
          <>
            <form action={resyncGoogleCalendar}>
              <button className="button button-secondary" type="submit">
                Şimdi senkronize et
              </button>
            </form>
            <a className="button button-secondary" href="/api/integrations/google-calendar/start">
              Bağlantıyı yenile
            </a>
          </>
        )}
        {connection && connection.status !== "revoked" ? (
          <>
            <ConfirmationDialog
              action={revokeGoogleCalendarConnection}
              confirmLabel="Yalnız bağlantıyı kaldır"
              description="Google’daki AkademikZihin takvimi kalır; yerel refresh token geri döndürülemez biçimde silinir."
              fields={{ connectionId: connection.id, cleanup: "connection" }}
              title="Google Calendar bağlantısını kaldır?"
              tone="danger"
            />
            <ConfirmationDialog
              action={revokeGoogleCalendarConnection}
              confirmLabel="Takvimi ve bağlantıyı sil"
              description="Önce Google’daki AkademikZihin takvimi ve etkinlikleri, ardından yerel bağlantı kalıcı olarak silinir."
              fields={{ connectionId: connection.id, cleanup: "calendar" }}
              title="Google takvimini de sil?"
              tone="danger"
            />
          </>
        ) : null}
      </div>
    </section>
  );
}
