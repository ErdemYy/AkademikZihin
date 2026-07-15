import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";

import {
  refreshCalendarAvailabilityAction,
  requestCalendarInboundSyncAction,
  resyncGoogleCalendar,
  revokeGoogleCalendarConnection,
  saveCalendarBusySourcesAction,
} from "../actions";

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
  readonly openConflicts: number;
  readonly pendingJobs: number;
  readonly syncState: {
    readonly deliveryMode: string;
    readonly fullSyncRequired: boolean;
    readonly lastFullSyncAt: string | null;
    readonly lastIncrementalSyncAt: string | null;
  } | null;
  readonly watchExpiresAt: string | null;
  readonly busySources: readonly {
    readonly id: string;
    readonly displayName: string;
    readonly accessRole: string;
    readonly selected: boolean;
  }[];
  readonly busyBlocks: readonly {
    readonly endsAt: string;
    readonly id: string;
    readonly startsAt: string;
  }[];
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
  openConflicts,
  pendingJobs,
  syncState,
  watchExpiresAt,
  busySources,
  busyBlocks,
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
          <div>
            <dt>Outbound</dt>
            <dd>{failedJobs ? "Hata var" : pendingJobs ? "Bekliyor" : "Hazır"}</dd>
          </div>
          <div>
            <dt>Inbound</dt>
            <dd>{syncState?.fullSyncRequired ? "Tam sync gerekli" : "Hazır"}</dd>
          </div>
          <div>
            <dt>Son tam sync</dt>
            <dd>
              {syncState?.lastFullSyncAt
                ? new Date(syncState.lastFullSyncAt).toLocaleString("tr-TR")
                : "Henüz yok"}
            </dd>
          </div>
          <div>
            <dt>Son artımlı sync</dt>
            <dd>
              {syncState?.lastIncrementalSyncAt
                ? new Date(syncState.lastIncrementalSyncAt).toLocaleString("tr-TR")
                : "Henüz yok"}
            </dd>
          </div>
          <div>
            <dt>Tetikleme</dt>
            <dd>{syncState?.deliveryMode === "push" ? "Push + polling" : "Polling"}</dd>
          </div>
          <div>
            <dt>Watch bitişi</dt>
            <dd>
              {watchExpiresAt
                ? new Date(watchExpiresAt).toLocaleString("tr-TR")
                : "Canlı kanal yok"}
            </dd>
          </div>
          <div>
            <dt>Açık çakışma</dt>
            <dd>{openConflicts}</dd>
          </div>
          <div>
            <dt>Uygunluk izni</dt>
            <dd>
              {connection.scopes.includes("https://www.googleapis.com/auth/calendar.freebusy") &&
              connection.scopes.includes(
                "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
              )
                ? "Verildi"
                : "İsteğe bağlı izin yok"}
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
            <form action={requestCalendarInboundSyncAction}>
              <input type="hidden" name="connectionId" value={connection.id} />
              <input type="hidden" name="mode" value="incremental" />
              <button className="button button-secondary" type="submit">
                Artımlı inbound sync iste
              </button>
            </form>
            <form action={requestCalendarInboundSyncAction}>
              <input type="hidden" name="connectionId" value={connection.id} />
              <input type="hidden" name="mode" value="full" />
              <button className="button button-secondary" type="submit">
                Tam inbound sync iste
              </button>
            </form>
            <a
              className="button button-secondary"
              href="/settings/integrations/google-calendar/conflicts"
            >
              Çakışmaları yönet ({openConflicts})
            </a>
            {connection.scopes.includes("https://www.googleapis.com/auth/calendar.freebusy") &&
            connection.scopes.includes(
              "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
            ) ? (
              <form action={refreshCalendarAvailabilityAction}>
                <input type="hidden" name="connectionId" value={connection.id} />
                <button className="button button-secondary" type="submit">
                  Uygunluk takvimlerini yenile
                </button>
              </form>
            ) : (
              <a
                className="button button-secondary"
                href="/api/integrations/google-calendar/start?feature=availability"
              >
                Uygunluk iznini ekle
              </a>
            )}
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
      {active && busySources.length ? (
        <form action={saveCalendarBusySourcesAction} className="form-stack">
          <input type="hidden" name="connectionId" value={connection.id} />
          <fieldset>
            <legend>Uygunluk hesabında kullanılacak takvimler</legend>
            <p className="muted">
              Yalnız takvim adı ve erişim rolü gösterilir; etkinlik ayrıntıları alınmaz.
            </p>
            {busySources.map((source) => (
              <label className="checkbox-row" key={source.id}>
                <input
                  defaultChecked={source.selected}
                  name="sourceId"
                  type="checkbox"
                  value={source.id}
                />
                <span>
                  {source.displayName} ({source.accessRole})
                </span>
              </label>
            ))}
          </fieldset>
          <button className="button button-secondary" type="submit">
            Uygunluk kaynaklarını kaydet
          </button>
        </form>
      ) : null}
      {active && busyBlocks.length ? (
        <section aria-labelledby="calendar-busy-blocks-title" className="form-stack">
          <div>
            <h3 id="calendar-busy-blocks-title">Müsait olmayan zamanlar</h3>
            <p className="muted">
              Yalnız başlangıç ve bitiş zamanları gösterilir; etkinlik başlığı veya ayrıntısı
              alınmaz.
            </p>
          </div>
          <ul className="plain-list">
            {busyBlocks.map((block) => (
              <li key={block.id}>
                {new Date(block.startsAt).toLocaleString("tr-TR", {
                  timeZone: "Europe/Istanbul",
                })}
                {" – "}
                {new Date(block.endsAt).toLocaleString("tr-TR", {
                  timeZone: "Europe/Istanbul",
                })}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}
