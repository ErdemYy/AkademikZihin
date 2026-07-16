import type { Metadata } from "next";

import {
  changePasswordAction,
  confirmAccountDeletionAction,
  downloadDataExportAction,
  globalSignOutAction,
  requestAccountDeletionAction,
  requestDataExportAction,
  revokeSecurityIntegrationAction,
} from "@/features/security/actions";
import { getSecuritySettings } from "@/features/security/queries";

export const metadata: Metadata = { title: "Güvenlik ve gizlilik" };
export const dynamic = "force-dynamic";

export default async function SecuritySettingsPage() {
  const data = await getSecuritySettings();
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Hesap koruması</p>
          <h1>Güvenlik ve gizlilik</h1>
          <p className="muted">
            Oturumlarınızı, kritik entegrasyonları ve veri haklarınızı yönetin.
          </p>
        </div>
      </header>

      <section className="panel">
        <h2>Şifre ve oturumlar</h2>
        <p className="muted">
          Supabase güvenli bir kullanıcı oturum listesi sunmadığı için burada sahte cihaz listesi
          gösterilmez. Global çıkış tüm yenileme oturumlarını geçersizleştirir.
        </p>
        <form action={changePasswordAction} className="form-grid">
          <label>
            Yeni şifre
            <input
              autoComplete="new-password"
              minLength={12}
              name="password"
              required
              type="password"
            />
          </label>
          <button className="button" type="submit">
            Şifreyi değiştir
          </button>
        </form>
        <form action={globalSignOutAction}>
          <button className="button button-secondary" type="submit">
            Bütün cihazlardan çıkış yap
          </button>
        </form>
      </section>

      <section className="panel">
        <h2>Aktif entegrasyonlar</h2>
        {[
          ...data.calendar.map((item) => ({
            id: item.id,
            label: `Google Calendar — ${item.calendar_name ?? item.status}`,
            type: "calendar" as const,
          })),
          ...data.email.map((item) => ({
            id: item.id,
            label: `${item.provider.toUpperCase()} — ${item.account_email ?? item.status}`,
            type: "email" as const,
          })),
          ...(data.telegram
            ? [
                {
                  id: data.telegram.id,
                  label: `Telegram — ${data.telegram.telegram_username ?? data.telegram.status}`,
                  type: "telegram" as const,
                },
              ]
            : []),
        ].map((item) => (
          <form action={revokeSecurityIntegrationAction} key={`${item.type}:${item.id}`}>
            <input name="connection_id" type="hidden" value={item.id} />
            <input name="type" type="hidden" value={item.type} />
            <span>{item.label} </span>
            <button className="button button-secondary" type="submit">
              Bağlantıyı kaldır
            </button>
          </form>
        ))}
        {!data.calendar.length && !data.email.length && !data.telegram ? (
          <p className="muted">Aktif entegrasyon yok.</p>
        ) : null}
      </section>

      <section className="panel">
        <h2>Verilerimi dışa aktar</h2>
        <p className="muted">
          Secret, token, ham e-posta gövdesi ve internal güvenlik alanları dışa aktarılmaz. Dosya 24
          saat tutulur; indirme bağlantısı 5 dakika geçerlidir.
        </p>
        <form action={requestDataExportAction}>
          <button className="button" type="submit">
            JSON dışa aktarma iste
          </button>
        </form>
        {data.exports.map((item) => (
          <div key={item.id}>
            <span>
              {new Date(item.requested_at).toLocaleString("tr-TR")} — {item.status}
            </span>
            {item.status === "ready" ? (
              <form action={downloadDataExportAction}>
                <input name="request_id" type="hidden" value={item.id} />
                <button className="button button-secondary" type="submit">
                  Güvenli bağlantıyla indir
                </button>
              </form>
            ) : null}
          </div>
        ))}
      </section>

      <section className="panel">
        <h2>Hesabımı sil</h2>
        <p className="muted">
          Silme iki aşamalıdır ve onaydan sonra 24 saatlik bekleme süresine alınır. Provider
          temizliği en iyi çaba ile uygulanır; başarısız uzak revoke işlemleri raporlanır.
        </p>
        {!data.deletion ? (
          <form action={requestAccountDeletionAction}>
            <button className="button button-secondary" type="submit">
              Silme talebi oluştur
            </button>
          </form>
        ) : data.deletion.status === "awaiting_reauthentication" ? (
          <form action={confirmAccountDeletionAction} className="form-grid">
            <input name="request_id" type="hidden" value={data.deletion.id} />
            <label>
              Onay için mevcut şifre
              <input autoComplete="current-password" name="password" required type="password" />
            </label>
            <button className="button button-secondary" type="submit">
              Kimliğimi doğrula ve silmeyi planla
            </button>
          </form>
        ) : (
          <p>Talep durumu: {data.deletion.status}</p>
        )}
      </section>

      <section className="panel">
        <h2>Son güvenlik olayları</h2>
        {data.events.length ? (
          <ul>
            {data.events.map((event) => (
              <li key={event.id}>
                {new Date(event.created_at).toLocaleString("tr-TR")} — {event.event_type} (
                {event.severity})
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Gösterilecek güvenlik olayı yok.</p>
        )}
      </section>
    </div>
  );
}
