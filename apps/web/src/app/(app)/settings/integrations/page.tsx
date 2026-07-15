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
  const [
    { data },
    { data: calendar },
    { count: pendingJobs },
    { count: failedJobs },
    { data: syncState },
    { count: openConflicts },
    { data: watchChannel },
    { data: busySources },
    { data: busyBlocks },
  ] = await Promise.all([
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
    supabase
      .from("calendar_sync_states")
      .select("delivery_mode,full_sync_required,last_full_sync_at,last_incremental_sync_at")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("calendar_sync_conflicts")
      .select("id", { count: "exact", head: true })
      .eq("status", "open"),
    supabase
      .from("calendar_watch_channels")
      .select("expires_at")
      .eq("status", "active")
      .order("expires_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("calendar_busy_sources")
      .select("id,display_name,access_role,selected")
      .order("display_name"),
    supabase
      .from("calendar_busy_blocks")
      .select("id,starts_at,ends_at,cache_expires_at")
      .gt("cache_expires_at", new Date().toISOString())
      .order("starts_at")
      .limit(20),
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
        openConflicts={openConflicts ?? 0}
        pendingJobs={pendingJobs ?? 0}
        syncState={
          syncState
            ? {
                deliveryMode: syncState.delivery_mode,
                fullSyncRequired: syncState.full_sync_required,
                lastFullSyncAt: syncState.last_full_sync_at,
                lastIncrementalSyncAt: syncState.last_incremental_sync_at,
              }
            : null
        }
        watchExpiresAt={watchChannel?.expires_at ?? null}
        busySources={(busySources ?? []).map((source) => ({
          accessRole: source.access_role,
          displayName: source.display_name,
          id: source.id,
          selected: source.selected,
        }))}
        busyBlocks={(busyBlocks ?? []).map((block) => ({
          endsAt: block.ends_at,
          id: block.id,
          startsAt: block.starts_at,
        }))}
      />
      <IntegrationTestCard />
    </div>
  );
}
