/**
 * What really leaves the phone when an error is reported (AMBRACE-115).
 *
 * The other analytics tests replace PostHog with a stand-in. This one runs
 * the real `posthog-react-native`, catches the request it makes, and reads
 * the batch it would send, so the scrub is checked on PostHog's own
 * exception payload and not only on our helpers.
 */
import { gunzipSync } from "node:zlib";

type Sent = { event: string; properties: Record<string, unknown> };

const ASHA = "Asha Verma";
const EMAIL = "asha.verma@example.com";
const PHONE = "+91 98765 43210";

let requests: { url: string; body: unknown }[] = [];
const realFetch = global.fetch;

beforeEach(() => {
  requests = [];
  process.env.EXPO_PUBLIC_POSTHOG_KEY = "phc_test_dummy_key";
  process.env.EXPO_PUBLIC_POSTHOG_HOST = "https://ph.example.test";
  global.fetch = jest.fn(async (url: string, init?: { body?: unknown }) => {
    requests.push({ url, body: init?.body });
    return { status: 200, text: async () => "{}", json: async () => ({}) };
  }) as unknown as typeof fetch;
});

afterEach(async () => {
  // The real client keeps a flush timer and an app-state listener.
  /* eslint-disable-next-line @typescript-eslint/no-require-imports */
  const posthog = require("./posthog") as typeof import("./posthog");
  let stopped: Promise<unknown> = Promise.resolve();
  posthog.withPostHog((client) => {
    stopped = client.shutdown();
  });
  await stopped;
  global.fetch = realFetch;
  delete process.env.EXPO_PUBLIC_POSTHOG_KEY;
  delete process.env.EXPO_PUBLIC_POSTHOG_HOST;
});

/** Every event in the batches PostHog sent, unzipped as its server would. */
function sentEvents(): Sent[] {
  return requests
    .filter(({ url }) => url.includes("/analytics/events"))
    .flatMap(({ body }) => {
      const text =
        typeof body === "string"
          ? body
          : gunzipSync(Buffer.from(body as Uint8Array)).toString("utf8");
      const parsed = JSON.parse(text) as { batch?: Sent[] } | Sent[];
      return Array.isArray(parsed) ? parsed : (parsed.batch ?? []);
    });
}

/**
 * PostHog builds an exception event a moment after it is reported, so its
 * queue is flushed until the event has gone, or for up to ten seconds.
 */
async function sentException(
  posthog: typeof import("./posthog"),
): Promise<Sent | undefined> {
  for (let tries = 0; tries < 40; tries += 1) {
    let flush: Promise<unknown> = Promise.resolve();
    posthog.withPostHog((client) => {
      flush = client.flush();
    });
    await flush;
    const found = sentEvents().find(({ event }) => event === "$exception");
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return undefined;
}

test("a reported error goes out with its stack, and without the student's name, email or phone", async () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const privacy = require("./privacy") as typeof import("./privacy");
  const posthog = require("./posthog") as typeof import("./posthog");
  /* eslint-enable @typescript-eslint/no-require-imports */
  privacy.rememberPersonalText({ name: ASHA });

  posthog.captureError(
    new TypeError(`Could not load ${ASHA}'s viva for ${EMAIL} on ${PHONE}`),
    { handled_by: "screen", screen: "/(app)/report/[id]" },
  );
  const exception = await sentException(posthog);
  // Names what was sent when the report is missing.
  expect(exception ?? sentEvents().map(({ event }) => event)).toMatchObject({
    event: "$exception",
  });
  const payload = JSON.stringify(exception);
  for (const personal of [ASHA, "Asha", EMAIL, "98765"])
    expect(payload).not.toContain(personal);

  const [first] = exception!.properties.$exception_list as {
    type: string;
    value: string;
    stacktrace?: { frames?: unknown[] };
  }[];
  expect(first.type).toBe("TypeError");
  expect(first.value).toBe(
    "Could not load [PERSONAL]'s viva for [EMAIL] on [PHONE]",
  );
  expect(first.stacktrace?.frames?.length).toBeGreaterThan(0);
  expect(exception!.properties).toMatchObject({
    handled_by: "screen",
    screen: "/(app)/report/[id]",
  });
}, 30_000);
