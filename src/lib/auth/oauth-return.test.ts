import { useSignInNotice } from "@/lib/auth/notice";
import { isOAuthReturn, routeIncomingLink } from "@/lib/auth/oauth-return";

let mockRunning = false;
jest.mock("@/lib/auth/google", () => ({
  isGoogleSignInRunning: () => mockRunning,
}));

beforeEach(() => {
  mockRunning = false;
  useSignInNotice.getState().setNotice(null);
});

describe("recognising the trip back from Google", () => {
  test.each([
    "ambrace-dev://?code=abc&state=xyz",
    "ambrace://?state=xyz&code=abc",
    "/?code=abc&state=xyz",
    "ambrace-dev://?error=access_denied&state=xyz",
    "ambrace-dev://?error_description=x&error=invalid_request&state=xyz",
  ])("%s is a Google return", (path) => {
    expect(isOAuthReturn(path)).toBe(true);
  });

  test.each([
    "ambrace-dev://",
    "/",
    "/join?code=ABC123",
    "/report/abc?state=open",
    "ambrace://?codes=1&states=2",
    "",
  ])("%s is an ordinary link", (path) => {
    expect(isOAuthReturn(path)).toBe(false);
  });
});

describe("what the router does with an incoming link", () => {
  const RETURN = "ambrace-dev://?code=abc&state=xyz";

  test("a Google return the waiting sign-in will read leaves the screen alone", () => {
    mockRunning = true;

    expect(routeIncomingLink({ path: RETURN, initial: false })).toBeNull();
    expect(useSignInNotice.getState().notice).toBeNull();
  });

  test("a Google return that has to start the app lands on sign-in with a note", () => {
    expect(routeIncomingLink({ path: RETURN, initial: true })).toBe("/");
    expect(useSignInNotice.getState().notice).toBe("google-interrupted");
  });

  test("a Google return that arrives after the sign-in gave up lands on sign-in with a note", () => {
    // The app came back to the front a moment before the link, which the
    // sign-in took for the tab being closed.
    expect(
      routeIncomingLink({
        path: "ambrace-dev://?error=access_denied&state=xyz",
        initial: false,
      }),
    ).toBe("/");
    expect(useSignInNotice.getState().notice).toBe("google-interrupted");
  });

  test.each(["ambrace-dev://", "ambrace://", "ambrace-dev:///"])(
    "the end of a sign-out (%s) does not move the screen",
    (path) => {
      expect(routeIncomingLink({ path, initial: false })).toBeNull();
    },
  );

  test("the bare app address that opens the app goes to the start", () => {
    expect(routeIncomingLink({ path: "ambrace://", initial: true })).toBe(
      "ambrace://",
    );
  });

  test.each([true, false])(
    "other links go where they point (initial: %s)",
    (initial) => {
      expect(routeIncomingLink({ path: "/join?code=ABC123", initial })).toBe(
        "/join?code=ABC123",
      );
      expect(useSignInNotice.getState().notice).toBeNull();
    },
  );

  test("never throws, whatever arrives", () => {
    expect(
      routeIncomingLink({
        path: undefined as unknown as string,
        initial: true,
      }),
    ).toBe("/");
  });
});
