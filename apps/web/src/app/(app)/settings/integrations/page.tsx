import type { Metadata } from "next";
import Link from "next/link";

import { IntegrationTestCard } from "@/features/integrations/components/integration-test-card";

export const metadata: Metadata = { title: "Entegrasyonlar" };

export default function IntegrationsPage() {
  return (
    <div className="page-stack">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Ayarlar</p>
          <h1>Entegrasyonlar</h1>
          <p className="muted">
            Otomasyon altyapısının güvenli server-side bağlantısını doğrulayın.
          </p>
        </div>
        <Link className="button button-ghost" href="/settings">
          Ayarlara dön
        </Link>
      </header>
      <IntegrationTestCard />
    </div>
  );
}
