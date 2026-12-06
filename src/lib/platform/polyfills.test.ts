const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function loadPolyfills() {
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("./polyfills");
  });
}

describe("crypto.randomUUID", () => {
  const engineOwn = Object.getOwnPropertyDescriptor(crypto, "randomUUID");

  afterEach(() => {
    // Back to whatever the test engine itself provides.
    if (engineOwn) Object.defineProperty(crypto, "randomUUID", engineOwn);
    else delete (crypto as { randomUUID?: unknown }).randomUUID;
  });

  it("is added on an engine that lacks it, as distinct version 4 UUIDs", () => {
    // Hermes, the phone's engine, has no randomUUID.
    Object.defineProperty(crypto, "randomUUID", {
      configurable: true,
      writable: true,
      value: undefined,
    });

    loadPolyfills();

    const ids = Array.from({ length: 50 }, () => crypto.randomUUID());
    for (const id of ids) expect(id).toMatch(UUID_V4);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("is built on the secure random source, not Math.random", () => {
    Object.defineProperty(crypto, "randomUUID", {
      configurable: true,
      writable: true,
      value: undefined,
    });
    const secure = jest.spyOn(crypto, "getRandomValues");
    const insecure = jest.spyOn(Math, "random");
    loadPolyfills();

    crypto.randomUUID();

    expect(secure).toHaveBeenCalledTimes(1);
    expect(insecure).not.toHaveBeenCalled();
    jest.restoreAllMocks();
  });

  it("leaves an engine's own implementation in place", () => {
    const own = jest.fn(() => "00000000-0000-4000-8000-000000000000" as const);
    Object.defineProperty(crypto, "randomUUID", {
      configurable: true,
      writable: true,
      value: own,
    });

    loadPolyfills();

    expect(crypto.randomUUID).toBe(own);
  });
});
