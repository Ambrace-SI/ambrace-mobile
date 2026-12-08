import { isLaunchReady, leaveDelay, MAX_HOLD_MS } from "./launch";

describe("leaveDelay", () => {
  it("keeps the launch for the rest of its short hold when the app is ready at once", () => {
    expect(leaveDelay(1000, 1000)).toBe(MAX_HOLD_MS);
    expect(leaveDelay(1000, 1200)).toBe(MAX_HOLD_MS - 200);
  });

  it("adds no wait when loading already took longer than the hold", () => {
    expect(leaveDelay(1000, 1000 + MAX_HOLD_MS)).toBe(0);
    expect(leaveDelay(1000, 9000)).toBe(0);
  });
});

describe("isLaunchReady", () => {
  const settled = { fontsSettled: true, profileSettled: false } as const;

  it("waits for fonts and for the stored session", () => {
    expect(
      isLaunchReady({ ...settled, fontsSettled: false, session: "signedOut" }),
    ).toBe(false);
    expect(isLaunchReady({ ...settled, session: "checking" })).toBe(false);
  });

  it("is ready at once for someone signed out", () => {
    expect(isLaunchReady({ ...settled, session: "signedOut" })).toBe(true);
  });

  it("waits for a signed-in student's profile to answer or fail", () => {
    expect(isLaunchReady({ ...settled, session: "signedIn" })).toBe(false);
    expect(
      isLaunchReady({ ...settled, session: "signedIn", profileSettled: true }),
    ).toBe(true);
  });
});
