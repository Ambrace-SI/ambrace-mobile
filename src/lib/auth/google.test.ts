import { continueWithGoogle } from "@/lib/auth/google";
import { useAuthStore } from "@/lib/auth/session";

/**
 * "Continue with Google". Google's sheet, the server and the sign-in library
 * are stand-ins: what matters here is what the student is left with after
 * each way the sign-in can end.
 */
const mockSignIn = jest.fn();
const mockRemoveStoredSession = jest.fn();
const mockConfirmSignIn = jest.fn();
const mockAskGoogleForIdToken = jest.fn();
const mockRouteGoogleSignIn = jest.fn();
const mockTrack = jest.fn();

jest.mock("aws-amplify/auth", () => ({
  signIn: (...args: unknown[]) => mockSignIn(...args),
  confirmSignIn: (...args: unknown[]) => mockConfirmSignIn(...args),
}));
jest.mock("aws-amplify/utils", () => ({ Hub: { listen: jest.fn() } }));
jest.mock("@/lib/auth/client", () => ({
  removeStoredSession: () => mockRemoveStoredSession(),
  getAccessToken: jest.fn(),
}));
jest.mock("@/lib/auth/google-native", () => ({
  askGoogleForIdToken: () => mockAskGoogleForIdToken(),
  forgetGoogleAccount: jest.fn(),
}));
jest.mock("@/lib/api/auth", () => ({
  routeGoogleSignIn: (...args: unknown[]) => mockRouteGoogleSignIn(...args),
}));
jest.mock("@/lib/analytics/events", () => ({
  track: (...args: unknown[]) => mockTrack(...args),
}));
jest.mock("@/lib/analytics/identity", () => ({ forgetStudent: jest.fn() }));

const ID_TOKEN = "google.id.token";
const failure = (name: string, message = "") =>
  Object.assign(new Error(message), { name });
const serverError = (status: number) =>
  Object.assign(new Error("request failed"), { status });

beforeEach(() => {
  jest.resetAllMocks();
  useAuthStore.getState().setStatus("signedOut");
  // Every step succeeds unless a test says otherwise.
  mockAskGoogleForIdToken.mockResolvedValue({
    status: "token",
    idToken: ID_TOKEN,
  });
  mockRemoveStoredSession.mockResolvedValue(undefined);
  mockRouteGoogleSignIn.mockResolvedValue({ username: "user-1" });
  mockSignIn.mockResolvedValue({
    isSignedIn: false,
    nextStep: { signInStep: "CONFIRM_SIGN_IN_WITH_CUSTOM_CHALLENGE" },
  });
  mockConfirmSignIn.mockResolvedValue({
    isSignedIn: true,
    nextStep: { signInStep: "DONE" },
  });
});

function expectNotSignedIn(reason: string) {
  expect(mockTrack).toHaveBeenCalledWith("sign_in_failed", {
    method: "google",
    reason,
  });
  expect(mockTrack).not.toHaveBeenCalledWith("signed_in", expect.anything());
  expect(useAuthStore.getState().status).toBe("signedOut");
}

test("the student is signed in with the Google token, as the account the server names", async () => {
  await expect(continueWithGoogle("sign_in")).resolves.toEqual({
    status: "signed-in",
  });

  expect(mockRouteGoogleSignIn).toHaveBeenCalledWith(ID_TOKEN);
  // Anyone's tokens still on this phone are dropped first.
  expect(mockRemoveStoredSession.mock.invocationCallOrder[0]).toBeLessThan(
    mockSignIn.mock.invocationCallOrder[0],
  );
  expect(mockSignIn).toHaveBeenCalledWith({
    username: "user-1",
    options: { authFlowType: "CUSTOM_WITHOUT_SRP" },
  });
  // Cognito is given the Google token itself to check, nothing weaker.
  expect(mockConfirmSignIn).toHaveBeenCalledWith({
    challengeResponse: ID_TOKEN,
  });
  expect(mockTrack).toHaveBeenNthCalledWith(1, "google_sign_in_started", {
    from: "sign_in",
  });
  expect(mockTrack).toHaveBeenCalledWith("signed_in", { method: "google" });
  expect(useAuthStore.getState().status).toBe("signedIn");
});

test("closing the sheet leaves the student where they were, with no error", async () => {
  mockAskGoogleForIdToken.mockResolvedValue({ status: "canceled" });

  await expect(continueWithGoogle("sign_up")).resolves.toEqual({
    status: "canceled",
  });

  expect(mockRouteGoogleSignIn).not.toHaveBeenCalled();
  expect(mockSignIn).not.toHaveBeenCalled();
  expectNotSignedIn("canceled");
});

test("when the sheet does not open, the student can retry or use a password", async () => {
  mockAskGoogleForIdToken.mockResolvedValue({ status: "unavailable" });

  const outcome = await continueWithGoogle("sign_in");

  expect(outcome).toMatchObject({
    status: "failed",
    message: expect.stringMatching(/email and password/),
  });
  expect(mockRouteGoogleSignIn).not.toHaveBeenCalled();
  expectNotSignedIn("sheet_unavailable");
});

test.each([
  ["will not match the account", 409],
  ["has Google sign-in switched off", 404],
])("a server that %s points to email and password", async (_name, status) => {
  mockRouteGoogleSignIn.mockRejectedValue(serverError(status));

  const outcome = await continueWithGoogle("sign_in");

  expect(outcome).toMatchObject({
    status: "failed",
    message: expect.stringMatching(/email and password/),
  });
  expect(mockSignIn).not.toHaveBeenCalled();
  expectNotSignedIn(`server_${status}`);
});

test.each([
  ["the server is failing", serverError(503), "server_503"],
  ["the server refuses the token", serverError(401), "server_401"],
  ["too many people sign in at once", serverError(429), "server_429"],
])(
  "when %s, the student is asked to try again",
  async (_name, error, reason) => {
    mockRouteGoogleSignIn.mockRejectedValue(error);

    await expect(continueWithGoogle("sign_in")).resolves.toEqual({
      status: "failed",
      message: "Google sign-in didn't finish. Please try again.",
    });
    expect(mockSignIn).not.toHaveBeenCalled();
    expectNotSignedIn(reason);
  },
);

test.each([
  [
    "the server",
    () => mockRouteGoogleSignIn.mockRejectedValue(new Error("timeout")),
    "server_unreachable",
  ],
  [
    "Cognito",
    () => mockSignIn.mockRejectedValue(failure("NetworkError")),
    "NetworkError",
  ],
])(
  "no connection to %s is described as that",
  async (_name, arrange, reason) => {
    arrange();

    await expect(continueWithGoogle("sign_in")).resolves.toMatchObject({
      status: "failed",
      message: expect.stringMatching(/connection/),
    });
    expectNotSignedIn(reason);
  },
);

test.each([
  [
    "Cognito refuses the sign-in",
    () => mockSignIn.mockRejectedValue(failure("NotAuthorizedException")),
    "NotAuthorizedException",
  ],
  [
    "Cognito asks for something other than the Google token",
    () =>
      mockSignIn.mockResolvedValue({
        isSignedIn: false,
        nextStep: { signInStep: "CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED" },
      }),
    "unexpected_step",
  ],
  [
    "Cognito rejects the Google token",
    () =>
      mockConfirmSignIn.mockRejectedValue(failure("NotAuthorizedException")),
    "NotAuthorizedException",
  ],
  [
    "the sign-in ends without a session",
    () =>
      mockConfirmSignIn.mockResolvedValue({
        isSignedIn: false,
        nextStep: { signInStep: "CONFIRM_SIGN_IN_WITH_CUSTOM_CHALLENGE" },
      }),
    "not_signed_in",
  ],
])(
  "when %s, nobody is signed in and the words never mention a password",
  async (_name, arrange, reason) => {
    arrange();

    await expect(continueWithGoogle("sign_in")).resolves.toEqual({
      status: "failed",
      message: "Google sign-in didn't finish. Please try again.",
    });
    expectNotSignedIn(reason);
  },
);

test("if the last student's tokens cannot be removed, nobody is signed in over them", async () => {
  mockRemoveStoredSession.mockRejectedValue(failure("Error", "keystore"));

  await expect(continueWithGoogle("sign_in")).resolves.toEqual({
    status: "failed",
    message: "Google sign-in didn't finish. Please try again.",
  });
  expect(mockSignIn).not.toHaveBeenCalled();
  expectNotSignedIn("Error");
});

test("a sign-in that failed does not get in the way of the next one", async () => {
  mockConfirmSignIn.mockRejectedValueOnce(failure("NotAuthorizedException"));

  expect(await continueWithGoogle("sign_in")).toMatchObject({
    status: "failed",
  });
  expect(await continueWithGoogle("sign_in")).toEqual({ status: "signed-in" });
  // Each attempt starts again from nobody and a new Cognito sign-in.
  expect(mockRemoveStoredSession).toHaveBeenCalledTimes(2);
  expect(mockSignIn).toHaveBeenCalledTimes(2);
});

test("after one ends, the next tap opens a fresh one", async () => {
  mockAskGoogleForIdToken.mockResolvedValueOnce({ status: "canceled" });

  expect(await continueWithGoogle("sign_in")).toEqual({ status: "canceled" });
  expect(await continueWithGoogle("sign_in")).toEqual({ status: "signed-in" });
  expect(mockAskGoogleForIdToken).toHaveBeenCalledTimes(2);
});
