import type { Metadata } from "next";
import Link from "next/link";

import { IntegrationTestCard } from "@/features/integrations/components/integration-test-card";
import { TelegramIntegrationCard } from "@/features/integrations/components/telegram-integration-card";
import { createClient } from "@/lib/supabase/server";
import { getTelegramBotUsername } from "@/lib/telegram/integration";

export const metadata: Metadata = { title: "Entegrasyonlar" };

export default async function IntegrationsPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("telegram_connections")
    .select("linked_at, status, telegram_display_name, telegram_username")
    .in("status", ["active", "pending"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const connection = data
    ? {
        linkedAt: data.linked_at,
        status: data.status as "active" | "pending" | "revoked",
        telegramDisplayName: data.telegram_display_name,
        telegramUsername: data.telegram_username,
      }
    : null;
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
      <TelegramIntegrationCard
        connection={connection}
        configured={Boolean(getTelegramBotUsername())}
      />
      <IntegrationTestCard />
    </div>
  );
}
