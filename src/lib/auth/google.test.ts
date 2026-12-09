import { continueWithGoogle } from "@/lib/auth/google";
import { useAuthStore } from "@/lib/auth/session";

/**
 * "Continue with Google". The sign-in library is a stand-in: what matters
 * here is what the student is left with after each way the trip can end.
 */
const mockSignInWithRedirect = jest.fn();
const mockConfigureAuth = jest.fn();
const mockTrack = jest.fn();

jest.mock("aws-amplify/auth", () => ({
  signInWithRedirect: (...args: unknown[]) => mockSignInWithRedirect(...args),
  signOut: jest.fn(),
}));
jest.mock("aws-amplify/utils", () => ({ Hub: { listen: jest.fn() } }));
jest.mock("@/lib/auth/client", () => ({
  configureAuth: () => mockConfigureAuth(),
  forgetStoredTokens: jest.fn(),
  getAccessToken: jest.fn(),
}));
jest.mock("@/lib/analytics/events", () => ({
  track: (...args: unknown[]) => mockTrack(...args),
}));
jest.mock("@/lib/analytics/identity", () => ({ forgetStudent: jest.fn() }));

const failure = (name: string, message = "") =>
  Object.assign(new Error(message), { name });

beforeEach(() => {
  mockSignInWithRedirect.mockReset();
  mockConfigureAuth.mockReset();
  mockTrack.mockReset();
  useAuthStore.getState().setStatus("signedOut");
});

test("asks Cognito for Google and lets the student in when it comes back", async () => {
  mockSignInWithRedirect.mockResolvedValue(undefined);

  await expect(continueWithGoogle("sign_in")).resolves.toEqual({
    status: "signed-in",
  });

  expect(mockConfigureAuth).toHaveBeenCalled();
  expect(mockSignInWithRedirect).toHaveBeenCalledWith({ provider: "Google" });
  expect(mockTrack).toHaveBeenNthCalledWith(1, "google_sign_in_started", {
    from: "sign_in",
  });
  expect(mockTrack).toHaveBeenCalledWith("signed_in", { method: "google" });
  expect(useAuthStore.getState().status).toBe("signedIn");
});

test("closing the Google tab leaves the student where they were, with no error", async () => {
  mockSignInWithRedirect.mockRejectedValue(
    failure("OAuthSignInException", "canceled"),
  );

  await expect(continueWithGoogle("sign_up")).resolves.toEqual({
    status: "canceled",
  });

  expect(mockTrack).toHaveBeenCalledWith("google_sign_in_started", {
    from: "sign_up",
  });
  expect(mockTrack).toHaveBeenCalledWith("sign_in_failed", {
    method: "google",
    reason: "canceled",
  });
  expect(useAuthStore.getState().status).toBe("signedOut");
});

test("an error from Google is explained in plain words and counted by name only", async () => {
  mockSignInWithRedirect.mockRejectedValue(
    failure("OAuthSignInException", "access_denied: user pool client mismatch"),
  );

  const outcome = await continueWithGoogle("sign_in");

  expect(outcome).toEqual({
    status: "failed",
    message: "Google sign-in didn't finish. Please try again.",
  });
  expect(mockTrack).toHaveBeenCalledWith("sign_in_failed", {
    method: "google",
    reason: "OAuthSignInException",
  });
  expect(useAuthStore.getState().status).toBe("signedOut");
});

test("no connection is described as that", async () => {
  mockSignInWithRedirect.mockRejectedValue(
    failure("NetworkError", "Network error"),
  );

  const outcome = await continueWithGoogle("sign_in");

  expect(outcome).toMatchObject({
    status: "failed",
    message: expect.stringMatching(/connection/),
  });
});

test("someone already signed in on this phone simply goes in", async () => {
  mockSignInWithRedirect.mockRejectedValue(
    failure(
      "UserAlreadyAuthenticatedException",
      "There is already a signed in user.",
    ),
  );

  await expect(continueWithGoogle("sign_in")).resolves.toEqual({
    status: "signed-in",
  });
  expect(useAuthStore.getState().status).toBe("signedIn");
  expect(mockTrack).not.toHaveBeenCalledWith(
    "sign_in_failed",
    expect.anything(),
  );
});

test("a second tap joins the sign-in already open instead of opening another tab", async () => {
  let finish: () => void = () => undefined;
  mockSignInWithRedirect.mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );

  const first = continueWithGoogle("sign_in");
  const second = continueWithGoogle("sign_in");
  finish();

  expect(await first).toEqual({ status: "signed-in" });
  expect(await second).toEqual({ status: "signed-in" });
  expect(mockSignInWithRedirect).toHaveBeenCalledTimes(1);
});

test("after one ends, the next tap opens a fresh one", async () => {
  mockSignInWithRedirect.mockRejectedValueOnce(
    failure("OAuthSignInException", "canceled"),
  );
  mockSignInWithRedirect.mockResolvedValueOnce(undefined);

  expect((await continueWithGoogle("sign_in")).status).toBe("canceled");
  expect((await continueWithGoogle("sign_in")).status).toBe("signed-in");
  expect(mockSignInWithRedirect).toHaveBeenCalledTimes(2);
});

test("says whether a sign-in is waiting for its trip back", async () => {
  const { isGoogleSignInRunning } =
    jest.requireActual<typeof import("@/lib/auth/google")>("@/lib/auth/google");
  let finish: () => void = () => undefined;
  mockSignInWithRedirect.mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );

  expect(isGoogleSignInRunning()).toBe(false);
  const pending = continueWithGoogle("sign_in");
  expect(isGoogleSignInRunning()).toBe(true);
  finish();
  await pending;

  expect(isGoogleSignInRunning()).toBe(false);
});
