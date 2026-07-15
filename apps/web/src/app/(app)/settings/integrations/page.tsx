import type { Metadata } from "next";
import Link from "next/link";

import { GoogleCalendarIntegrationCard } from "@/features/integrations/components/google-calendar-integration-card";
import { IntegrationTestCard } from "@/features/integrations/components/integration-test-card";
import { TelegramIntegrationCard } from "@/features/integrations/components/telegram-integration-card";
import { createClient } from "@/lib/supabase/server";
import { getTelegramBotUsername } from "@/lib/telegram/integration";

export const metadata: Metadata = { title: "Entegrasyonlar" };

export default async function IntegrationsPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ google?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const [{ data }, { data: calendar }, { count: pendingJobs }, { count: failedJobs }] =
    await Promise.all([
      supabase
        .from("telegram_connections")
        .select("linked_at, status, telegram_display_name, telegram_username")
        .in("status", ["active", "pending"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("calendar_connections")
        .select("id, status, calendar_name, connected_at, last_successful_sync_at, granted_scopes")
        .in("status", ["pending", "active", "reauthorization_required", "error", "revoked"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("calendar_sync_jobs")
        .select("id", { count: "exact", head: true })
        .in("status", ["pending", "processing", "retry_wait"]),
      supabase
        .from("calendar_sync_jobs")
        .select("id", { count: "exact", head: true })
        .in("status", ["failed", "conflict"]),
    ]);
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
      <GoogleCalendarIntegrationCard
        configured={Boolean(
          process.env.GOOGLE_CLIENT_ID &&
          process.env.GOOGLE_CLIENT_SECRET &&
          process.env.GOOGLE_TOKEN_ENCRYPTION_KEY,
        )}
        connection={
          calendar
            ? {
                calendarName: calendar.calendar_name,
                connectedAt: calendar.connected_at,
                id: calendar.id,
                lastSuccessfulSyncAt: calendar.last_successful_sync_at,
                scopes: calendar.granted_scopes,
                status: calendar.status,
              }
            : null
        }
        failedJobs={failedJobs ?? 0}
        feedback={params.google ?? null}
        pendingJobs={pendingJobs ?? 0}
      />
      <IntegrationTestCard />
    </div>
  );
}
