export type BackendHealth =
  | { reachable: true; database: string }
  | {
      reachable: false;
      reason: "timeout" | "network" | "bad_status" | "bad_body";
      status?: number;
    };

const DEFAULT_TIMEOUT_MS = 8000;

/**
 * Asks the backend's public `/health` route whether it is up. Never throws:
 * the caller always gets an answer it can show.
 */
export async function checkBackendHealth(
  baseUrl: string,
  options: { fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<BackendHealth> {
  const { fetchImpl = fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(`${baseUrl}/health`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      return {
        reachable: false,
        reason: "bad_status",
        status: response.status,
      };
    }

    const body: unknown = await response.json().catch(() => null);
    if (!isHealthBody(body)) {
      return { reachable: false, reason: "bad_body" };
    }
    return { reachable: true, database: body.database ?? "unknown" };
  } catch {
    return {
      reachable: false,
      reason: controller.signal.aborted ? "timeout" : "network",
    };
  } finally {
    clearTimeout(timer);
  }
}

function isHealthBody(
  body: unknown,
): body is { status: "healthy"; database?: string } {
  return (
    typeof body === "object" &&
    body !== null &&
    (body as { status?: unknown }).status === "healthy"
  );
}
