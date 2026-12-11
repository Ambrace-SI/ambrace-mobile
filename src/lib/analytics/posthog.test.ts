import { ANALYTICS_ON, freshAnalytics } from "@/test-helpers/fake-posthog";

/**
 * PostHog's own code is replaced by a stand-in that records what it is asked.
 * The adapter remembers whether it has started, so each test takes a fresh
 * copy (`freshAnalytics`) with the settings it wants.
 */
jest.mock("posthog-react-native", () => ({
  __esModule: true,
  default: jest.requireActual("@/test-helpers/fake-posthog").FakePostHog,
}));

const originalEnv = { ...process.env };
afterEach(() => {
  process.env = { ...originalEnv };
});

describe("whether analytics are on", () => {
  test("with a project key and an address, they are", () => {
    const { posthog, events } = freshAnalytics();

    expect(posthog.readAnalyticsSettings()).toEqual({
      apiKey: "phc_test_dummy_key",
      apiHost: "https://ph.example.test",
    });
    expect(events.analyticsOn()).toBe(true);
  });

  test.each([
    ["no key", { ...ANALYTICS_ON, EXPO_PUBLIC_POSTHOG_KEY: undefined }],
    ["the placeholder", { ...ANALYTICS_ON, EXPO_PUBLIC_POSTHOG_KEY: "unset" }],
    ["no address", { ...ANALYTICS_ON, EXPO_PUBLIC_POSTHOG_HOST: undefined }],
    [
      "an address that is not https",
      { ...ANALYTICS_ON, EXPO_PUBLIC_POSTHOG_HOST: "http://ph.example.test" },
    ],
  ])("with %s, they are off and nothing is started", (_, settings) => {
    const { posthog, events, vendor } = freshAnalytics(settings);

    expect(posthog.readAnalyticsSettings()).toBeNull();
    expect(events.analyticsOn()).toBe(false);

    posthog.captureEvent("example");
    posthog.captureEvent("example");

    expect(vendor.clients).toHaveLength(0);
  });

  test("the key and address are used as given, without stray spaces", () => {
    const { posthog } = freshAnalytics();

    expect(
      posthog.readAnalyticsSettings({
        EXPO_PUBLIC_POSTHOG_KEY: " phc_test_dummy_key ",
        EXPO_PUBLIC_POSTHOG_HOST: " https://ph.example.test\n",
      }),
    ).toEqual({
      apiKey: "phc_test_dummy_key",
      apiHost: "https://ph.example.test",
    });
  });
});

describe("starting PostHog", () => {
  test("happens on the first event, and once however many follow", () => {
    const { posthog, vendor } = freshAnalytics();
    expect(vendor.clients).toHaveLength(0);

    posthog.captureEvent("first");
    posthog.captureEvent("second");

    expect(vendor.clients).toHaveLength(1);
    expect(vendor.clients[0].apiKey).toBe("phc_test_dummy_key");
    expect(vendor.clients[0].capture.mock.calls.map(([name]) => name)).toEqual([
      "first",
      "second",
    ]);
  });

  test("a profile exists only for someone who signed in, and no screen is recorded", () => {
    const { posthog, vendor } = freshAnalytics();
    posthog.captureEvent("example");

    expect(vendor.clients[0].options).toMatchObject({
      host: "https://ph.example.test",
      personProfiles: "identified_only",
      enableSessionReplay: false,
    });
  });

  test("errors are caught for us: crashes and lost promises, not console noise", () => {
    const { posthog, vendor } = freshAnalytics();
    posthog.captureEvent("example");

    expect(vendor.clients[0].options).toMatchObject({
      errorTracking: {
        autocapture: {
          uncaughtExceptions: true,
          unhandledRejections: true,
          // React logs every render error too: one report per error.
          console: [],
        },
      },
    });
  });

  test("an error report loses personal details and credentials before it leaves", () => {
    const { posthog, vendor, privacy } = freshAnalytics();
    privacy.rememberPersonalText({ name: "Asha Verma" });
    posthog.captureEvent("example");
    const beforeSend = vendor.clients[0].options.before_send as (
      event: unknown,
    ) => unknown;

    expect(
      beforeSend({
        event: "$exception",
        properties: {
          $exception_list: [
            {
              value:
                "Asha Verma (student@example.test) failed at wss://live.test/?access_token=tok",
            },
          ],
        },
      }),
    ).toEqual({
      event: "$exception",
      properties: {
        $exception_list: [
          { value: "[PERSONAL] ([EMAIL]) failed at wss://live.test/" },
        ],
      },
    });
  });

  test("every event is scrubbed on its way out", () => {
    const { posthog, vendor } = freshAnalytics();
    posthog.captureEvent("example");
    const beforeSend = vendor.clients[0].options.before_send as (
      event: unknown,
    ) => unknown;

    expect(
      beforeSend({
        event: "voice_connection_error",
        properties: { message: "failed at wss://live.test/?access_token=tok" },
      }),
    ).toEqual({
      event: "voice_connection_error",
      properties: {
        message: "failed at wss://live.test/?access_token=[REDACTED]",
      },
    });
    // PostHog passes null for an event another rule already dropped.
    expect(beforeSend(null)).toBeNull();
  });

  test("if it cannot be started, analytics stay off and the app carries on", () => {
    const { posthog, vendor } = freshAnalytics();
    vendor.constructorFails = true;

    expect(() => posthog.captureEvent("example")).not.toThrow();

    // It is not tried again on every event.
    vendor.constructorFails = false;
    posthog.captureEvent("example");
    expect(vendor.clients).toHaveLength(0);
  });

  test("a failure inside PostHog never reaches the app", () => {
    const { posthog, vendor } = freshAnalytics();
    posthog.captureEvent("example");
    vendor.clients[0].capture.mockImplementation(() => {
      throw new Error("queue full");
    });

    expect(() => posthog.captureEvent("example")).not.toThrow();
    expect(() =>
      posthog.withPostHog(() => {
        throw new Error("anything");
      }),
    ).not.toThrow();
  });
});

describe("what an event may carry", () => {
  test("anything that names the student, or repeats what they said, is dropped", () => {
    const { posthog, vendor } = freshAnalytics();

    posthog.captureEvent("example", {
      subject: "Science",
      name: "Test Student",
      Email: "student@example.test",
      phone_number: "+910000000000",
      transcript: "what was said",
      token: "secret",
      missing: undefined,
      nothing: null,
    });

    expect(vendor.clients[0].capture.mock.calls[0].slice(0, 2)).toEqual([
      "example",
      { subject: "Science" },
    ]);
  });

  test("audio, and text too long to be a label, are dropped", () => {
    const { posthog, vendor } = freshAnalytics();

    posthog.captureEvent("example", {
      packets: 12,
      samples: new Float32Array(4),
      bytes: new ArrayBuffer(8),
      essay: "x".repeat(501),
      label: "x".repeat(500),
      accepted: false,
    });

    expect(vendor.clients[0].capture.mock.calls[0][1]).toEqual({
      packets: 12,
      label: "x".repeat(500),
      accepted: false,
    });
  });

  test("is stamped with the moment it happened", () => {
    jest.useFakeTimers({ now: new Date("2026-11-23T10:00:00Z") });
    try {
      const { posthog, vendor } = freshAnalytics();

      posthog.captureEvent("example");

      expect(vendor.clients[0].capture.mock.calls[0][2]).toEqual({
        timestamp: new Date("2026-11-23T10:00:00Z"),
      });
    } finally {
      jest.useRealTimers();
    }
  });

  test("a voice measurement goes through the same rules", () => {
    const { posthog, vendor } = freshAnalytics();

    posthog.captureVoiceEvent("voice_connection_error", {
      telemetry_session_id: "anon-uuid-555",
      connection_error_count: 1,
      error_type: "WebSocketError",
      error_category: "gemini_connection",
      model_name: "models/gemini-live",
      // None of these may leave the phone, whoever passes them.
      user_id: "user-1",
      student_name: "Test Student",
      raw_error: "refused wss://example.test/socket?key=AIzaSyExample",
      safe_error_message: "refused",
      error_message: "refused",
      audio: new Uint8Array([0, 1, 2, 3]),
      raw_audio: new ArrayBuffer(16),
    });

    expect(vendor.clients[0].capture.mock.calls[0].slice(0, 2)).toEqual([
      "voice_connection_error",
      {
        telemetry_session_id: "anon-uuid-555",
        connection_error_count: 1,
        error_type: "WebSocketError",
        error_category: "gemini_connection",
        model_name: "models/gemini-live",
      },
    ]);
  });
});

describe("reporting a caught error", () => {
  test("sends the error itself, with what the caller adds and nothing private", () => {
    const { posthog, vendor } = freshAnalytics();
    const error = new TypeError("boom");

    posthog.captureError(error, { boundary: "screen", email: "x@y.test" });

    expect(vendor.clients[0].captureException).toHaveBeenCalledWith(error, {
      boundary: "screen",
    });
  });

  test("goes nowhere when analytics are off", () => {
    const { posthog, vendor } = freshAnalytics({});
    posthog.captureError(new Error("boom"));
    expect(vendor.clients).toHaveLength(0);
  });
});

describe("product events", () => {
  test("carry their name and what the screen gave them", () => {
    const { events, vendor } = freshAnalytics();

    events.track("signed_in", { method: "password" });

    expect(vendor.clients[0].capture.mock.calls[0].slice(0, 2)).toEqual([
      "signed_in",
      { method: "password" },
    ]);
  });

  test("an event with nothing to say sends no properties", () => {
    const { events, vendor } = freshAnalytics();

    events.track("signed_out");

    expect(vendor.clients[0].capture.mock.calls[0].slice(0, 2)).toEqual([
      "signed_out",
      {},
    ]);
  });

  test("go nowhere when analytics are off", () => {
    const { events, vendor } = freshAnalytics({});

    expect(() => events.track("signed_out")).not.toThrow();
    expect(vendor.clients).toHaveLength(0);
  });

  test("say whether PostHog was handed them, for a screen that must know", () => {
    const { events, vendor } = freshAnalytics();
    expect(events.track("signed_out")).toBe(true);

    vendor.clients[0].capture.mockImplementation(() => {
      throw new Error("queue full");
    });
    expect(events.track("signed_out")).toBe(false);
  });

  test("are not taken when PostHog could not start", () => {
    const { events, vendor } = freshAnalytics();
    vendor.constructorFails = true;

    expect(events.track("signed_out")).toBe(false);
    expect(freshAnalytics({}).events.track("signed_out")).toBe(false);
  });
});

describe("describing an error without repeating it", () => {
  test("nothing at all is still an answer", () => {
    const { posthog } = freshAnalytics();

    expect(posthog.sanitizeErrorMessage(null)).toEqual({
      error_type: "UnknownError",
      error_category: "unknown",
      safe_message: "An unknown error occurred",
    });
  });

  test.each([
    ["WebSocket closed", "gemini_connection"],
    ["Network request failed", "gemini_connection"],
    ["The microphone stopped", "audio_pipeline"],
    ["Audio could not be played", "audio_pipeline"],
    ["Credential expired", "authentication"],
    ["Something else", "general"],
  ])("%s is filed under %s", (message, category) => {
    const { posthog } = freshAnalytics();

    expect(posthog.sanitizeErrorMessage(new Error(message))).toMatchObject({
      error_type: "Error",
      error_category: category,
    });
  });

  test("addresses, keys and tokens are removed, and the text is kept short", () => {
    const { posthog } = freshAnalytics();

    const { safe_message } = posthog.sanitizeErrorMessage(
      `refused wss://live.test/socket?key=AIzaSyExample then https://x.test/a token=abc123 auth_tokens/abc.def ${"x".repeat(300)}`,
    );

    expect(safe_message).not.toMatch(/live\.test|x\.test|AIza|abc123|abc\.def/);
    expect(safe_message).toHaveLength(150);
  });

  test("something thrown that is not an Error is described by its text", () => {
    const { posthog } = freshAnalytics();

    expect(posthog.sanitizeErrorMessage("plain failure")).toEqual({
      error_type: "Error",
      error_category: "general",
      safe_message: "plain failure",
    });
  });
});
