/**
 * A stand-in for `posthog-react-native` that records what it is asked. Use:
 *
 *   jest.mock("posthog-react-native", () => ({
 *     __esModule: true,
 *     default: require("@/test-helpers/fake-posthog").FakePostHog,
 *   }));
 *
 * A test that reloads the analytics modules must read `posthogState` from the
 * same reload (see `freshAnalytics`), or it watches a copy nothing writes to.
 */
export const posthogState = {
  clients: [] as FakePostHog[],
  /** Set to make the next client fail to start. */
  constructorFails: false,
  /** Who PostHog believes is using the phone, as its own storage would hold. */
  identified: null as string | null,
};

export class FakePostHog {
  capture = jest.fn();
  captureException = jest.fn();
  register = jest.fn();
  unregister = jest.fn();
  identify = jest.fn((id: string) => {
    posthogState.identified = id;
  });
  reset = jest.fn(() => {
    posthogState.identified = null;
  });
  getDistinctId = jest.fn(() => posthogState.identified ?? "anonymous-device");

  constructor(
    public readonly apiKey: string,
    public readonly options: Record<string, unknown>,
  ) {
    if (posthogState.constructorFails)
      throw new Error("PostHog could not start");
    posthogState.clients.push(this);
  }
}

export const ANALYTICS_ON = {
  EXPO_PUBLIC_POSTHOG_KEY: "phc_test_dummy_key",
  EXPO_PUBLIC_POSTHOG_HOST: "https://ph.example.test",
};

/**
 * A fresh copy of the analytics modules, as on a new launch of the app, built
 * with the given settings. Nothing is started until something is sent.
 */
export function freshAnalytics(
  settings: Record<string, string | undefined> = ANALYTICS_ON,
) {
  for (const name of Object.keys(ANALYTICS_ON)) delete process.env[name];
  for (const [name, value] of Object.entries(settings))
    if (value !== undefined) process.env[name] = value;
  jest.resetModules();
  /* eslint-disable @typescript-eslint/no-require-imports */
  const fake =
    require("@/test-helpers/fake-posthog") as typeof import("@/test-helpers/fake-posthog");
  return {
    vendor: fake.posthogState,
    posthog:
      require("@/lib/analytics/posthog") as typeof import("@/lib/analytics/posthog"),
    events:
      require("@/lib/analytics/events") as typeof import("@/lib/analytics/events"),
    identity:
      require("@/lib/analytics/identity") as typeof import("@/lib/analytics/identity"),
    privacy:
      require("@/lib/analytics/privacy") as typeof import("@/lib/analytics/privacy"),
  };
  /* eslint-enable @typescript-eslint/no-require-imports */
}
