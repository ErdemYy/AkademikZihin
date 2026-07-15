import { NextResponse } from "next/server";
import { z } from "zod";

import { registerPushDevice, revokePushDevice } from "@/lib/notifications/device-vault";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAuthenticatedUser } from "@/lib/supabase/auth";

const registrationSchema = z.object({
  appVersion: z.string().trim().max(50).optional(),
  deviceLabel: z.string().trim().max(100).optional(),
  platform: z.enum(["android", "ios", "web", "mock"]),
  token: z.string().trim().min(10).max(4096),
});

const revokeSchema = z.object({ deviceId: z.uuid() });

const requireRequestUser = async (request: Request) => {
  const authorization = request.headers.get("authorization");
  if (authorization?.startsWith("Bearer ")) {
    const token = authorization.slice("Bearer ".length).trim();
    if (!token) throw new Error("EMPTY_BEARER_TOKEN");
    const { data, error } = await createAdminClient().auth.getUser(token);
    if (error || !data.user) throw new Error("INVALID_BEARER_TOKEN");
    return data.user;
  }
  return requireAuthenticatedUser();
};

export async function POST(request: Request) {
  try {
    const user = await requireRequestUser(request);
    const parsed = registrationSchema.parse(await request.json());
    const deviceId = await registerPushDevice({
      ...(parsed.appVersion ? { appVersion: parsed.appVersion } : {}),
      ...(parsed.deviceLabel ? { deviceLabel: parsed.deviceLabel } : {}),
      platform: parsed.platform,
      token: parsed.token,
      userId: user.id,
    });
    return NextResponse.json({ deviceId }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "PUSH_DEVICE_REGISTRATION_REJECTED" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireRequestUser(request);
    const { deviceId } = revokeSchema.parse(await request.json());
    await revokePushDevice(user.id, deviceId);
    return NextResponse.json({ revoked: true });
  } catch {
    return NextResponse.json({ error: "PUSH_DEVICE_REVOKE_REJECTED" }, { status: 400 });
  }
}
