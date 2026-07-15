import type { ApiErrorResponse } from "@akademikzihin/shared-types";
import type { AutomationRequest, AutomationResponse } from "@akademikzihin/shared-types";

export interface ApiRequestOptions {
  readonly body?: unknown;
  readonly headers?: Readonly<Record<string, string>>;
  readonly method?: "DELETE" | "GET" | "PATCH" | "POST" | "PUT";
  readonly path: string;
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
}

export interface ApiClient {
  request<TResponse>(options: ApiRequestOptions): Promise<TResponse>;
}

export interface AutomationClient {
  send<TData = Record<string, unknown>>(
    request: AutomationRequest,
    options: AutomationSendOptions,
  ): Promise<AutomationResponse<TData>>;
}

export interface AutomationSendOptions {
  readonly authorization: string;
  readonly signal?: AbortSignal;
  readonly timeoutMs?: number;
}

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number | undefined;

  public constructor(message: string, code: string, status?: number) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
  }
}

export interface CreateApiClientOptions {
  readonly baseUrl: string;
  readonly defaultTimeoutMs?: number;
  readonly fetchImplementation?: typeof fetch;
}

const readError = async (response: Response): Promise<ApiErrorResponse | undefined> => {
  try {
    return (await response.json()) as ApiErrorResponse;
  } catch {
    return undefined;
  }
};

export const createApiClient = ({
  baseUrl,
  defaultTimeoutMs = 10_000,
  fetchImplementation = fetch,
}: CreateApiClientOptions): ApiClient => ({
  async request<TResponse>(options: ApiRequestOptions): Promise<TResponse> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? defaultTimeoutMs);
    const abortFromCaller = (): void => controller.abort();
    options.signal?.addEventListener("abort", abortFromCaller, { once: true });

    try {
      const response = await fetchImplementation(new URL(options.path, baseUrl), {
        ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          ...options.headers,
        },
        method: options.method ?? "GET",
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorResponse = await readError(response);
        throw new ApiClientError(
          errorResponse?.error.message ?? "API isteği başarısız oldu.",
          errorResponse?.error.code ?? "API_REQUEST_FAILED",
          response.status,
        );
      }

      return (await response.json()) as TResponse;
    } catch (error) {
      if (error instanceof ApiClientError) throw error;
      if (controller.signal.aborted) {
        throw new ApiClientError(
          "API isteği zaman aşımına uğradı veya iptal edildi.",
          "REQUEST_ABORTED",
        );
      }
      throw new ApiClientError("API isteği tamamlanamadı.", "NETWORK_ERROR");
    } finally {
      clearTimeout(timeout);
      options.signal?.removeEventListener("abort", abortFromCaller);
    }
  },
});
