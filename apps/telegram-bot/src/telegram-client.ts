import { redactSecrets } from "./security.js";

export interface TelegramClientOptions {
  readonly baseUrl?: string;
  readonly fetchImplementation?: typeof fetch;
  readonly token: string;
}

export class TelegramApiError extends Error {
  public constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "TelegramApiError";
  }
}

export class TelegramClient {
  readonly #baseUrl: string;
  readonly #fetch: typeof fetch;
  readonly #token: string;

  public constructor({
    baseUrl = "https://api.telegram.org",
    fetchImplementation = fetch,
    token,
  }: TelegramClientOptions) {
    this.#baseUrl = baseUrl.replace(/\/$/, "");
    this.#fetch = fetchImplementation;
    this.#token = token;
  }

  public async call<TResult>(method: string, body: Record<string, unknown> = {}): Promise<TResult> {
    const response = await this.#fetch(`${this.#baseUrl}/bot${this.#token}/${method}`, {
      body: JSON.stringify(body),
      headers: { "content-type": "application/json" },
      method: "POST",
      signal: AbortSignal.timeout(10_000),
    });
    const payload = (await response.json().catch(() => null)) as {
      description?: string;
      ok?: boolean;
      result?: TResult;
    } | null;
    if (!response.ok || !payload?.ok || payload.result === undefined) {
      const description = redactSecrets(
        payload?.description ?? `Telegram HTTP ${response.status}`,
        [this.#token],
      );
      throw new TelegramApiError(response.status, description);
    }
    return payload.result;
  }
}

export const TELEGRAM_COMMANDS = [
  { command: "yardim", description: "Kullanılabilir komutları göster" },
  { command: "bugun", description: "Bugünkü akademik planı göster" },
  { command: "dersler", description: "Aktif dersleri listele" },
  { command: "odevler", description: "Açık ödevleri listele" },
  { command: "sinavlar", description: "Yaklaşan sınavları listele" },
  { command: "plan", description: "Yaklaşan planı göster" },
  { command: "baglanti", description: "Bağlantı durumunu göster" },
  { command: "iptal", description: "Bekleyen işlemi iptal et" },
] as const;
