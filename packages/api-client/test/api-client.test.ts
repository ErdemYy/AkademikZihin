import { describe, expect, it, vi } from "vitest";

import { createApiClient } from "../src/index.js";

describe("createApiClient", () => {
  it("başarılı JSON yanıtını döndürür", async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ status: "ok" }), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      }),
    );
    const client = createApiClient({ baseUrl: "http://localhost:3000", fetchImplementation });

    await expect(client.request<{ status: string }>({ path: "/health" })).resolves.toEqual({
      status: "ok",
    });
  });

  it("standart API hatasını korur", async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { code: "NOT_READY", message: "Servis hazır değil." },
          success: false,
        }),
        { headers: { "Content-Type": "application/json" }, status: 503 },
      ),
    );
    const client = createApiClient({ baseUrl: "http://localhost:3000", fetchImplementation });

    await expect(client.request({ path: "/health" })).rejects.toMatchObject({
      code: "NOT_READY",
      status: 503,
    });
  });
});
