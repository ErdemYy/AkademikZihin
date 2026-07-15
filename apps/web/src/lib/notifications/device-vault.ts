import "server-only";

import { createHash } from "node:crypto";

import { createAdminClient } from "@/lib/supabase/admin";

import { decryptPushToken, encryptPushToken } from "./encryption";
import { getNotificationEnvironment } from "./env";

export const tokenHash = (token: string): string =>
  createHash("sha256").update(token).digest("hex");

export const registerPushDevice = async (input: {
  appVersion?: string;
  deviceLabel?: string;
  platform: "android" | "ios" | "web" | "mock";
  token: string;
  userId: string;
}): Promise<string> => {
  const hash = tokenHash(input.token);
  const encrypted = encryptPushToken(input.token, hash);
  const environment = getNotificationEnvironment();
  const { data, error } = await createAdminClient().rpc("upsert_push_device_secret", {
    p_app_version: input.appVersion ?? "",
    p_device_label: input.deviceLabel ?? "",
    p_key_version: environment.NOTIFICATION_TOKEN_ENCRYPTION_KEY_VERSION,
    p_platform: input.platform,
    p_token_encrypted: encrypted,
    p_token_fingerprint: hash.slice(0, 12),
    p_token_hash: hash,
    p_user_id: input.userId,
  });
  if (error) throw error;
  return data;
};

export const loadPushToken = async (deviceId: string): Promise<string | null> => {
  const { data, error } = await createAdminClient().rpc("get_push_device_secret", {
    p_device_id: deviceId,
  });
  if (error) throw error;
  const secret = data[0];
  if (!secret) return null;
  return decryptPushToken(secret.token_encrypted, secret.token_hash);
};

export const revokePushDevice = async (userId: string, deviceId: string): Promise<void> => {
  const { error } = await createAdminClient().rpc("revoke_push_device", {
    p_device_id: deviceId,
    p_user_id: userId,
  });
  if (error) throw error;
};
