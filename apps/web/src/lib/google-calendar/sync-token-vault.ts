import "server-only";

import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin";

import { decryptSecret, encryptSecret } from "./encryption";
import { getGoogleCalendarEnvironment } from "./env";

const storedTokenSchema = z.object({
  connectionId: z.string().uuid(),
  syncStateId: z.string().uuid(),
  tokenEncrypted: z.unknown().nullable(),
  tokenKeyVersion: z.number().int().positive().nullable(),
  userId: z.string().uuid(),
});

const associatedData = (userId: string, connectionId: string, syncStateId: string): string =>
  `calendar-sync:${userId}:${connectionId}:${syncStateId}`;

export async function readCalendarSyncToken(syncStateId: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("get_calendar_sync_token", {
    p_sync_state_id: syncStateId,
  });
  if (error || !data) throw new Error("CALENDAR_SYNC_TOKEN_READ_FAILED");
  const stored = storedTokenSchema.parse(data);
  if (!stored.tokenEncrypted) return null;
  return decryptSecret(
    stored.tokenEncrypted,
    associatedData(stored.userId, stored.connectionId, stored.syncStateId),
  );
}

export function encryptCalendarSyncToken(input: {
  connectionId: string;
  syncStateId: string;
  token: string;
  userId: string;
}): { envelope: ReturnType<typeof encryptSecret>; keyVersion: number } {
  const environment = getGoogleCalendarEnvironment();
  return {
    envelope: encryptSecret(
      input.token,
      associatedData(input.userId, input.connectionId, input.syncStateId),
    ),
    keyVersion: environment.GOOGLE_TOKEN_ENCRYPTION_KEY_VERSION,
  };
}
