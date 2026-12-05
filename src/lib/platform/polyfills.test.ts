import "./polyfills";

describe("crypto.randomUUID", () => {
  it("returns distinct version 4 UUIDs", () => {
    const pattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    const first = crypto.randomUUID();
    expect(first).toMatch(pattern);
    expect(crypto.randomUUID()).not.toBe(first);
  });
});
