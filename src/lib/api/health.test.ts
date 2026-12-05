import { checkBackendHealth } from "./health";

const BASE = "https://api.example.test";

function respondWith(status: number, body: unknown): typeof fetch {
  return jest.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => {
      if (body instanceof Error) throw body;
      return body;
    },
  })) as unknown as typeof fetch;
}

describe("checkBackendHealth", () => {
  it("reports a healthy backend and calls /health", async () => {
    const fetchImpl = respondWith(200, {
      status: "healthy",
      database: "connected",
    });

    await expect(checkBackendHealth(BASE, { fetchImpl })).resolves.toEqual({
      reachable: true,
      database: "connected",
    });
    expect(fetchImpl).toHaveBeenCalledWith(
      `${BASE}/health`,
      expect.objectContaining({ signal: expect.anything() }),
    );
  });

  it("reports an error status", async () => {
    const fetchImpl = respondWith(503, {});

    await expect(checkBackendHealth(BASE, { fetchImpl })).resolves.toEqual({
      reachable: false,
      reason: "bad_status",
      status: 503,
    });
  });

  it.each([{ status: "degraded" }, "ok", null, new Error("not json")])(
    "reports an unexpected body (%p)",
    async (body) => {
      const fetchImpl = respondWith(200, body);

      await expect(checkBackendHealth(BASE, { fetchImpl })).resolves.toEqual({
        reachable: false,
        reason: "bad_body",
      });
    },
  );

  it("reports a network failure", async () => {
    const fetchImpl = jest.fn(async () => {
      throw new TypeError("Network request failed");
    }) as unknown as typeof fetch;

    await expect(checkBackendHealth(BASE, { fetchImpl })).resolves.toEqual({
      reachable: false,
      reason: "network",
    });
  });

  it("gives up after the timeout", async () => {
    const fetchImpl = jest.fn(
      (_url: string, init: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener("abort", () =>
            reject(new Error("aborted")),
          );
        }),
    ) as unknown as typeof fetch;

    await expect(
      checkBackendHealth(BASE, { fetchImpl, timeoutMs: 10 }),
    ).resolves.toEqual({ reachable: false, reason: "timeout" });
  });
});
