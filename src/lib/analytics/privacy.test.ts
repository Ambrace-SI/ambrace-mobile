import {
  forgetPersonalText,
  PRIVATE_CLASS,
  rememberPersonalText,
  scrubErrorEvent,
  scrubPersonalText,
  scrubSecrets,
  withoutQuery,
} from "@/lib/analytics/privacy";

describe("removing credentials", () => {
  test("a sign-in code and state in an address", () => {
    expect(scrubSecrets("https://x.test/cb?code=abc123&state=s1&next=/v")).toBe(
      "https://x.test/cb?code=[REDACTED]&state=[REDACTED]&next=/v",
    );
  });

  test("every kind of token carried in an address, after a ?, a & or a #", () => {
    expect(
      scrubSecrets(
        "https://x.test/cb#access_token=a1&id_token=b2&refresh_token=c3&token=d4&key=e5",
      ),
    ).toBe(
      "https://x.test/cb#access_token=[REDACTED]&id_token=[REDACTED]&refresh_token=[REDACTED]&token=[REDACTED]&key=[REDACTED]",
    );
  });

  test("an address with nothing secret in it is left alone", () => {
    expect(scrubSecrets("https://x.test/report/session-1?tab=notes")).toBe(
      "https://x.test/report/session-1?tab=notes",
    );
  });

  test("a live session token and an API key inside error text", () => {
    expect(
      scrubSecrets("failed: auth_tokens/abc-123.def and AIzaSyExample_key-1"),
    ).toBe("failed: [REDACTED_TOKEN] and [REDACTED_KEY]");
  });

  test("however deeply the text is nested", () => {
    expect(
      scrubSecrets({
        list: [{ value: "wss://live.test/?access_token=tok" }],
        count: 3,
        nothing: null,
      }),
    ).toEqual({
      list: [{ value: "wss://live.test/?access_token=[REDACTED]" }],
      count: 3,
      nothing: null,
    });
  });

  test("an event's timestamp survives: PostHog refuses an event whose time is not a date", () => {
    const timestamp = new Date("2026-11-23T10:00:00Z");

    const scrubbed = scrubSecrets({
      event: "$screen",
      timestamp,
      properties: { $current_url: "https://x.test/cb?code=abc" },
    });

    expect(scrubbed.timestamp).toBe(timestamp);
    expect(scrubbed.properties.$current_url).toBe(
      "https://x.test/cb?code=[REDACTED]",
    );
  });

  test("anything that is not a plain object or a list is passed through untouched", () => {
    const pattern = /a/;
    const list = new Map([["k", "token=abc"]]);

    expect(scrubSecrets({ pattern, list })).toEqual({ pattern, list });
    expect(scrubSecrets({ pattern }).pattern).toBe(pattern);
    expect(scrubSecrets(42)).toBe(42);
    expect(scrubSecrets(undefined)).toBeUndefined();
  });

  test("an object with no prototype is still searched", () => {
    const bare = Object.assign(Object.create(null), { url: "?token=abc" });

    expect(scrubSecrets(bare)).toEqual({ url: "?token=[REDACTED]" });
  });

  test("a value that contains itself cannot hang the app", () => {
    type Loop = { text: string; again?: Loop };
    const loop: Loop = { text: "?token=abc" };
    loop.again = loop;

    const scrubbed = scrubSecrets(loop);

    expect(scrubbed.text).toBe("?token=[REDACTED]");
    expect(scrubbed.again?.again?.text).toBe("?token=[REDACTED]");
  });

  test("an address is cut at its query or its fragment, whichever comes first", () => {
    expect(withoutQuery("https://x.test/a?b=1#c")).toBe("https://x.test/a");
    expect(withoutQuery("https://x.test/a#c")).toBe("https://x.test/a");
    expect(withoutQuery("https://x.test/a")).toBe("https://x.test/a");
  });

  test("private content is marked with the class PostHog itself honours", () => {
    expect(PRIVATE_CLASS).toBe("ph-no-capture");
  });
});

describe("removing personal details from error text (AMBRACE-115)", () => {
  afterEach(() => forgetPersonalText());

  test.each([
    ["Invalid email test.student@example.test", "Invalid email [EMAIL]"],
    ["No account for A.B+c@mail.example.co.in.", "No account for [EMAIL]."],
    ["Bad number +91 98765 43210", "Bad number [PHONE]"],
    ["Bad number 9876543210!", "Bad number [PHONE]!"],
    ["Call +1 (555) 123-4567 now", "Call [PHONE] now"],
    ["Bad number +910000000000", "Bad number [PHONE]"],
  ])("%s", (text, expected) => {
    expect(scrubPersonalText(text)).toBe(expected);
  });

  test.each([
    "HTTP 404 at line 42:17 on 2026-12-11 for viva 20261211093000000000-abcdef",
    "Timed out at 2026-12-11 10:57 after 30000 ms",
    "Could not reach 192.168.100.200 (v1.2.3)",
    "Expired at 1765450620000",
    "Session 3f2a9c1e-0b4d-4e6f-9a8b-7c6d5e4f3a2b closed",
  ])("numbers that are not phone numbers stay: %s", (text) => {
    expect(scrubPersonalText(text)).toBe(text);
  });

  test("a phone number after a date is still found", () => {
    expect(scrubPersonalText("2026-12-11 +91 98765 43210")).toBe(
      "2026-12-11 [PHONE]",
    );
  });

  test("an address keeps its path and loses its query, where a name can hide", () => {
    expect(
      scrubPersonalText(
        "GET https://api.test/v1/groups/join?name=Riya%20S failed",
      ),
    ).toBe("GET https://api.test/v1/groups/join failed");
  });

  test("the signed-in student's own details are removed wherever they appear", () => {
    rememberPersonalText({
      name: "Riya Sharma",
      details: ["Example School", null, "", "+910000000000"],
    });

    expect(
      scrubPersonalText("Cannot read riya sharma of Example School, said Riya"),
    ).toBe("Cannot read [PERSONAL] of [PERSONAL], said [PERSONAL]");
  });

  test("a school's words alone are ordinary words and stay", () => {
    rememberPersonalText({ details: ["The Main Public School"] });

    expect(scrubPersonalText("Cannot read property 'main' of the school")).toBe(
      "Cannot read property 'main' of the school",
    );
  });

  test("forgetting the student stops removing their details", () => {
    rememberPersonalText({ name: "Riya Sharma" });
    forgetPersonalText();

    expect(scrubPersonalText("Riya Sharma")).toBe("Riya Sharma");
  });

  test("very long text, which may be a pasted conversation, is cut short", () => {
    expect(scrubPersonalText("x".repeat(2000))).toHaveLength(500);
  });

  test("only error reports are rewritten; product events are left to their own rules", () => {
    rememberPersonalText({ name: "Riya Sharma" });
    const exception = {
      event: "$exception",
      properties: {
        $exception_list: [
          {
            type: "TypeError",
            value: "Riya Sharma is not a function (riya@example.test)",
            stacktrace: {
              frames: [{ filename: "index.android.bundle", lineno: 1 }],
            },
          },
        ],
        screen: "/(app)/report/[id]",
      },
    };

    expect(scrubErrorEvent(exception)).toEqual({
      event: "$exception",
      properties: {
        $exception_list: [
          {
            type: "TypeError",
            value: "[PERSONAL] is not a function ([EMAIL])",
            stacktrace: {
              frames: [{ filename: "index.android.bundle", lineno: 1 }],
            },
          },
        ],
        screen: "/(app)/report/[id]",
      },
    });
    const other = { event: "signed_in", properties: { note: "Riya Sharma" } };
    expect(scrubErrorEvent(other)).toBe(other);
  });

  test("PostHog's own properties, which link and sort a report, are never changed", () => {
    rememberPersonalText({ name: "Dev Kumar" });
    const properties = {
      $exception_list: [{ type: "Error", value: "Dev failed" }],
      $exception_steps: [{ $message: "opened Dev's report" }],
      $session_id: "0193c5f2-1a2b-7c3d-8e4f-5a6b7c8d9e0f",
      $app_namespace: "in.ambrace.app.dev",
      $app_name: "Ambrace Dev",
      screen: "/(app)/report/[id]",
    };

    expect(
      scrubErrorEvent({ event: "$exception", properties }).properties,
    ).toEqual({
      ...properties,
      $exception_list: [{ type: "Error", value: "[PERSONAL] failed" }],
      $exception_steps: [{ $message: "opened [PERSONAL]'s report" }],
    });
  });
});
