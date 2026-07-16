import type { Metadata } from "next";
import Link from "next/link";

import {
  NotificationTestForm,
  PreferencesForm,
  ProfileForm,
} from "@/features/settings/components/settings-forms";
import { getSettings } from "@/features/settings/queries";

export const metadata: Metadata = { title: "Ayarlar" };

export default async function SettingsPage() {
  const { preferences, profile } = await getSettings();
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Kişisel ayarlar</p>
          <h1>Ayarlar</h1>
          <p className="muted">
            Profilinizi, yerel saatlerinizi ve bildirim tercihlerinizi yönetin.
          </p>
        </div>
      </header>
      <section className="panel">
        <h2>Profil</h2>
        <ProfileForm profile={profile} />
      </section>
      <section className="panel">
        <h2>Bildirim tercihleri</h2>
        <PreferencesForm preferences={preferences} />
      </section>
      <section className="panel">
        <h2>Bildirim kanallarını test et</h2>
        <NotificationTestForm />
      </section>
      <section className="panel">
        <h2>Entegrasyonlar</h2>
        <p className="muted">
          n8n otomasyon motorunun güvenli sunucu bağlantısını geliştirme ortamında sınayın.
        </p>
        <Link className="button button-secondary" href="/settings/integrations">
          Entegrasyon ayarlarını aç
        </Link>
      </section>
      <section className="panel">
        <h2>Güvenlik ve gizlilik</h2>
        <p className="muted">
          Şifrenizi, global oturum kapatmayı, veri dışa aktarmayı ve hesap silme talebini yönetin.
        </p>
        <Link className="button button-secondary" href="/settings/security">
          Güvenlik ayarlarını aç
        </Link>
      </section>
    </div>
  );
}
