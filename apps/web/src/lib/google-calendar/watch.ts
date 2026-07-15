import "server-only";

import { createHash, randomBytes, randomUUID } from "node:crypto";

import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin";

import { GoogleCalendarClient } from "./client";
import { getGoogleCalendarEnvironment } from "./env";
import { getGoogleAccessToken } from "./token-vault";

const uuidSchema = z.string().uuid();
const sha256 = (value: string): string => createHash("sha256").update(value).digest("hex");

export async function manageCalendarWatchChannel(input: {
  connectionId: string;
  fetchImplementation?: typeof fetch;
  requestId: string;
}): Promise<{ mode: "polling" | "push"; requestId: string; expiresAt?: string }> {
  const connectionId = uuidSchema.parse(input.connectionId);
  const environment = getGoogleCalendarEnvironment();
  const admin = createAdminClient();
  if (!environment.GOOGLE_CALENDAR_WEBHOOK_URL) {
    await admin
      .from("calendar_sync_states")
      .update({ delivery_mode: "polling" })
      .eq("calendar_connection_id", connectionId);
    return { mode: "polling", requestId: input.requestId };
  }
  const { data: connection, error } = await admin
    .from("calendar_connections")
    .select("id,user_id,status,calendar_id")
    .eq("id", connectionId)
    .single();
  if (error || connection.status !== "active" || !connection.calendar_id)
    throw new Error("CALENDAR_CONNECTION_NOT_ACTIVE");
  const { data: currentChannel } = await admin
    .from("calendar_watch_channels")
    .select("expires_at")
    .eq("calendar_connection_id", connection.id)
    .eq("status", "active")
    .order("expires_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (
    currentChannel &&
    Date.parse(currentChannel.expires_at) >
      Date.now() + environment.GOOGLE_CALENDAR_WATCH_RENEWAL_LEAD_MINUTES * 60_000
  ) {
    return { expiresAt: currentChannel.expires_at, mode: "push", requestId: input.requestId };
  }
  const fetchImplementation = input.fetchImplementation ?? fetch;
  const token = await getGoogleAccessToken(connection.id, fetchImplementation);
  const client = new GoogleCalendarClient(token, fetchImplementation);
  const channelId = randomUUID();
  const channelToken = randomBytes(32).toString("base64url");
  const requestedExpiration = Date.now() + 7 * 24 * 60 * 60 * 1_000;
  const watched = await client.watchEvents({
    address: environment.GOOGLE_CALENDAR_WEBHOOK_URL,
    calendarId: connection.calendar_id,
    channelId,
    expiration: requestedExpiration,
    token: channelToken,
  });
  const expiresAt = new Date(Number(watched.expiration ?? requestedExpiration)).toISOString();
  const { error: insertError } = await admin.from("calendar_watch_channels").insert({
    calendar_connection_id: connection.id,
    channel_id: channelId,
    channel_token_hash: sha256(channelToken),
    expires_at: expiresAt,
    provider_calendar_id: connection.calendar_id,
    resource_id: watched.resourceId,
    status: "active",
    user_id: connection.user_id,
  });
  if (insertError) throw new Error("CALENDAR_WATCH_RECORD_FAILED");
  await admin
    .from("calendar_sync_states")
    .update({ delivery_mode: "push", sync_requested_at: new Date().toISOString() })
    .eq("calendar_connection_id", connection.id);

  const { data: previous } = await admin
    .from("calendar_watch_channels")
    .select("id,channel_id,resource_id")
    .eq("calendar_connection_id", connection.id)
    .eq("status", "active")
    .neq("channel_id", channelId);
  for (const old of previous ?? []) {
    try {
      await client.stopChannel(old.channel_id, old.resource_id);
      await admin
        .from("calendar_watch_channels")
        .update({ status: "stopped", stopped_at: new Date().toISOString() })
        .eq("id", old.id);
    } catch {
      await admin.from("calendar_watch_channels").update({ status: "error" }).eq("id", old.id);
    }
  }
  return { expiresAt, mode: "push", requestId: input.requestId };
}

export async function acceptCalendarPushNotification(headers: Headers): Promise<{
  accepted: boolean;
  duplicate: boolean;
}> {
  const channelId = headers.get("x-goog-channel-id");
  const channelToken = headers.get("x-goog-channel-token");
  const resourceId = headers.get("x-goog-resource-id");
  const messageNumber = headers.get("x-goog-message-number");
  if (!channelId || !channelToken || !resourceId || !messageNumber || !/^\d+$/u.test(messageNumber))
    throw new Error("CALENDAR_WATCH_AUTH_FAILED");
  const { data, error } = await createAdminClient().rpc("register_calendar_push_notification", {
    p_channel_id: channelId,
    p_channel_token_hash: sha256(channelToken),
    p_message_number: Number(messageNumber),
    p_resource_id: resourceId,
  });
  if (error || !data) throw new Error("CALENDAR_WATCH_AUTH_FAILED");
  return z.object({ accepted: z.boolean(), duplicate: z.boolean() }).parse(data);
}
