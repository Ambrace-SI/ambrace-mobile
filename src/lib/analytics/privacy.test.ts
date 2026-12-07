import {
  PRIVATE_CLASS,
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
