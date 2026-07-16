import {
  connectMockEmailAction,
  revokeEmailConnectionAction,
  syncEmailConnectionAction,
} from "@/features/email/actions";
import { getEmailOverview } from "@/features/email/queries";

export default async function EmailConnectionsPage() {
  const { connections } = await getEmailOverview();
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">OAuth tokenları yalnızca sunucuda</p>
          <h1>E-posta bağlantıları</h1>
        </div>
        <a className="button" href="/api/integrations/email/start?returnTo=/email/connections">
          Gmail bağla
        </a>
      </header>
      <form action={connectMockEmailAction}>
        <button className="button secondary" type="submit">
          Yerel mock hesabı ekle
        </button>
      </form>
      <section className="card-grid">
        {connections.map((connection) => (
          <article className="subtle-card" key={connection.id}>
            <h2>{connection.account_email}</h2>
            <p className="muted">
              {connection.provider} · {connection.status}
            </p>
            {connection.last_error_code ? <p>{connection.last_error_code}</p> : null}
            <div className="button-row">
              {connection.status === "active" ? (
                <form action={syncEmailConnectionAction}>
                  <input name="connection_id" type="hidden" value={connection.id} />
                  <button className="button" type="submit">
                    Şimdi eşitle ve analiz et
                  </button>
                </form>
              ) : null}
              <form action={revokeEmailConnectionAction}>
                <input name="connection_id" type="hidden" value={connection.id} />
                <button className="text-button" type="submit">
                  Bağlantıyı kaldır
                </button>
              </form>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
