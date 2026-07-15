import "server-only";

import { importPKCS8, SignJWT } from "jose";
import { z } from "zod";

import { getNotificationEnvironment } from "./env";

export class NotificationProviderError extends Error {
  public constructor(
    public readonly code: string,
    public readonly retryable: boolean,
    public readonly invalidDestination = false,
  ) {
    super(code);
    this.name = "NotificationProviderError";
  }
}

export interface EmailMessage {
  readonly html: string;
  readonly subject: string;
  readonly text: string;
  readonly to: string;
}

export interface PushMessage {
  readonly body: string;
  readonly data: Readonly<Record<string, string>>;
  readonly title: string;
  readonly token: string;
}

export interface EmailProvider {
  sendEmail(message: EmailMessage): Promise<{ messageId: string }>;
}

export interface PushProvider {
  sendPush(message: PushMessage): Promise<{ messageId: string }>;
}

const fetchWithTimeout = async (url: URL, init: RequestInit): Promise<Response> => {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    getNotificationEnvironment().NOTIFICATION_REQUEST_TIMEOUT_MS,
  );
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch {
    throw new NotificationProviderError("NOTIFICATION_PROVIDER_TIMEOUT", true);
  } finally {
    clearTimeout(timeout);
  }
};

const mapStatus = (status: number, invalidDestination = false): NotificationProviderError => {
  if (status === 429) return new NotificationProviderError("NOTIFICATION_RATE_LIMITED", true);
  if (status >= 500)
    return new NotificationProviderError("NOTIFICATION_PROVIDER_UNAVAILABLE", true);
  if (invalidDestination) return new NotificationProviderError("PUSH_TOKEN_INVALID", false, true);
  return new NotificationProviderError("NOTIFICATION_DELIVERY_REJECTED", false);
};

export class HttpEmailProvider implements EmailProvider {
  public async sendEmail(message: EmailMessage): Promise<{ messageId: string }> {
    const environment = getNotificationEnvironment();
    const endpoint = environment.EMAIL_PROVIDER === "resend" ? "emails" : "send";
    const response = await fetchWithTimeout(new URL(endpoint, environment.EMAIL_API_BASE_URL), {
      body: JSON.stringify({ ...message, from: environment.EMAIL_FROM }),
      headers: {
        Authorization: `Bearer ${environment.EMAIL_PROVIDER_API_KEY}`,
        "Content-Type": "application/json",
      },
      method: "POST",
    });
    if (!response.ok) throw mapStatus(response.status);
    const parsed = z.object({ id: z.string().min(1) }).safeParse(await response.json());
    if (!parsed.success) throw new NotificationProviderError("EMAIL_INVALID_RESPONSE", false);
    return { messageId: parsed.data.id };
  }
}

let firebaseToken: { expiresAt: number; value: string } | undefined;

const getFirebaseAccessToken = async (): Promise<string> => {
  const environment = getNotificationEnvironment();
  if (environment.FCM_PROVIDER === "mock") return "mock-fcm-access-token";
  if (firebaseToken && firebaseToken.expiresAt > Date.now() + 60_000) return firebaseToken.value;
  const issuedAt = Math.floor(Date.now() / 1000);
  const privateKey = await importPKCS8(
    environment.FIREBASE_PRIVATE_KEY.replaceAll("\\n", "\n"),
    "RS256",
  );
  const assertion = await new SignJWT({
    scope: "https://www.googleapis.com/auth/firebase.messaging",
  })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(environment.FIREBASE_CLIENT_EMAIL)
    .setAudience(environment.FIREBASE_TOKEN_URL)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + 3600)
    .sign(privateKey);
  const response = await fetchWithTimeout(new URL(environment.FIREBASE_TOKEN_URL), {
    body: new URLSearchParams({
      assertion,
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    }),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    method: "POST",
  });
  if (!response.ok) throw mapStatus(response.status);
  const parsed = z
    .object({ access_token: z.string().min(1), expires_in: z.number().int().positive() })
    .parse(await response.json());
  firebaseToken = { expiresAt: Date.now() + parsed.expires_in * 1000, value: parsed.access_token };
  return parsed.access_token;
};

export class FcmHttpV1Provider implements PushProvider {
  public async sendPush(message: PushMessage): Promise<{ messageId: string }> {
    const environment = getNotificationEnvironment();
    const accessToken = await getFirebaseAccessToken();
    const response = await fetchWithTimeout(
      new URL(
        `projects/${environment.FIREBASE_PROJECT_ID}/messages:send`,
        environment.FCM_API_BASE_URL,
      ),
      {
        body: JSON.stringify({
          message: {
            data: message.data,
            notification: { body: message.body, title: message.title },
            token: message.token,
          },
        }),
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        method: "POST",
      },
    );
    if (!response.ok) {
      const value: unknown = await response.json().catch(() => null);
      const invalid =
        response.status === 404 ||
        JSON.stringify(value).includes("UNREGISTERED") ||
        JSON.stringify(value).includes("registration-token-not-registered");
      throw mapStatus(response.status, invalid);
    }
    const parsed = z.object({ name: z.string().min(1) }).safeParse(await response.json());
    if (!parsed.success) throw new NotificationProviderError("PUSH_INVALID_RESPONSE", false);
    return { messageId: parsed.data.name };
  }
}

export const createEmailProvider = (): EmailProvider => new HttpEmailProvider();
export const createPushProvider = (): PushProvider => new FcmHttpV1Provider();
