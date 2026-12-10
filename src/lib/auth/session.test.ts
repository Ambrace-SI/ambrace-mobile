/**
 * Whether someone is signed in on this phone. The sign-in library and the
 * token are stand-ins; the store the screens route on is the real one. The
 * module starts watching once, so each test loads a fresh copy.
 */
type HubListener = (capsule: { payload: { event: string } }) => void;

const mockHubListeners: HubListener[] = [];
const mockRemoveStoredSession = jest.fn();
const mockFinishRemovingStoredSession = jest.fn();
const mockConfigureAuth = jest.fn();
const mockGetAccessToken = jest.fn();
const mockTrack = jest.fn();
const mockForgetStudent = jest.fn();

jest.mock("aws-amplify/utils", () => ({
  Hub: {
    listen: (channel: string, listener: HubListener) => {
      if (channel === "auth") mockHubListeners.push(listener);
    },
  },
}));
const mockForgetGoogleAccount = jest.fn();
jest.mock("@/lib/auth/google-native", () => ({
  forgetGoogleAccount: () => mockForgetGoogleAccount(),
}));
jest.mock("@/lib/auth/client", () => ({
  configureAuth: () => mockConfigureAuth(),
  getAccessToken: () => mockGetAccessToken(),
  removeStoredSession: () => mockRemoveStoredSession(),
  finishRemovingStoredSession: () => mockFinishRemovingStoredSession(),
}));
jest.mock("@/lib/analytics/events", () => ({
  track: (...args: unknown[]) => mockTrack(...args),
}));
jest.mock("@/lib/analytics/identity", () => ({
  forgetStudent: () => mockForgetStudent(),
}));

function freshSession() {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("@/lib/auth/session") as typeof import("@/lib/auth/session");
}

const hub = (event: string) =>
  mockHubListeners.forEach((listener) => listener({ payload: { event } }));

/** Lets the stored session finish being read. */
const settled = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
  mockHubListeners.length = 0;
  for (const mock of [
    mockRemoveStoredSession,
    mockFinishRemovingStoredSession,
    mockConfigureAuth,
    mockGetAccessToken,
    mockTrack,
    mockForgetStudent,
    mockForgetGoogleAccount,
  ])
    mock.mockReset();
  mockGetAccessToken.mockResolvedValue(null);
  mockRemoveStoredSession.mockResolvedValue(undefined);
  mockFinishRemovingStoredSession.mockResolvedValue(undefined);
  mockForgetGoogleAccount.mockResolvedValue(undefined);
});

describe("at launch", () => {
  test("nothing is known until the stored session has been read", () => {
    const { useAuthStore } = freshSession();

    expect(useAuthStore.getState().status).toBe("checking");
  });

  test("a stored token means signed in", async () => {
    mockGetAccessToken.mockResolvedValue("access-token");
    const { useAuthStore, watchAuthSession } = freshSession();

    watchAuthSession();
    expect(useAuthStore.getState().status).toBe("checking");
    await settled();

    expect(mockConfigureAuth).toHaveBeenCalled();
    expect(useAuthStore.getState().status).toBe("signedIn");
  });

  test("no token means signed out", async () => {
    const { useAuthStore, watchAuthSession } = freshSession();

    watchAuthSession();
    await settled();

    expect(useAuthStore.getState().status).toBe("signedOut");
  });

  test("a sign-in that finished while the session was being read wins", async () => {
    let answer: (token: string | null) => void = () => undefined;
    mockGetAccessToken.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const { useAuthStore, watchAuthSession } = freshSession();
    watchAuthSession();

    hub("signedIn");
    answer(null);
    await settled();

    expect(useAuthStore.getState().status).toBe("signedIn");
  });

  test("a sign-out that could not remove its tokens is finished before they are read", async () => {
    mockGetAccessToken.mockResolvedValue(null);
    const { useAuthStore, watchAuthSession } = freshSession();

    watchAuthSession();
    await settled();

    expect(
      mockFinishRemovingStoredSession.mock.invocationCallOrder[0],
    ).toBeLessThan(mockGetAccessToken.mock.invocationCallOrder[0]);
    expect(useAuthStore.getState().status).toBe("signedOut");
  });

  test("the student who left is not signed back in when their tokens still cannot be removed, or the note cannot be read", async () => {
    mockFinishRemovingStoredSession.mockRejectedValue(new Error("keystore"));
    mockGetAccessToken.mockResolvedValue("their-old-token");
    const { useAuthStore, watchAuthSession } = freshSession();

    watchAuthSession();
    await settled();

    expect(mockGetAccessToken).not.toHaveBeenCalled();
    expect(useAuthStore.getState().status).toBe("signedOut");
  });

  test("watching is set up once, however often it is asked for", async () => {
    const { watchAuthSession } = freshSession();

    watchAuthSession();
    watchAuthSession();
    await settled();

    expect(mockHubListeners).toHaveLength(1);
    expect(mockGetAccessToken).toHaveBeenCalledTimes(1);
  });
});

describe("following the sign-in library", () => {
  async function watching() {
    mockGetAccessToken.mockResolvedValue("access-token");
    const session = freshSession();
    session.watchAuthSession();
    await settled();
    return session;
  }

  test("signing in and out is followed", async () => {
    const { useAuthStore } = await watching();

    hub("signedOut");
    expect(useAuthStore.getState().status).toBe("signedOut");

    hub("signedIn");
    expect(useAuthStore.getState().status).toBe("signedIn");
  });

  test("clearing the phone before a sign-in forgets nobody: there is nobody", async () => {
    const { useAuthStore } = await watching();
    useAuthStore.getState().setStatus("signedOut");

    hub("signedOut");

    expect(mockForgetStudent).not.toHaveBeenCalled();
    expect(useAuthStore.getState().status).toBe("signedOut");
  });

  test("a refresh token that has run out signs the student out", async () => {
    const { useAuthStore } = await watching();

    hub("tokenRefresh_failure");

    expect(useAuthStore.getState().status).toBe("signedOut");
    expect(mockForgetStudent).toHaveBeenCalled();
  });

  test("a routine token refresh changes nothing", async () => {
    const { useAuthStore } = await watching();

    hub("tokenRefresh");

    expect(useAuthStore.getState().status).toBe("signedIn");
  });
});

describe("signing out", () => {
  test("is counted, forgets the student and ends the session", async () => {
    const { leaveAmbrace, useAuthStore } = freshSession();
    useAuthStore.getState().setStatus("signedIn");

    await leaveAmbrace();

    expect(mockTrack).toHaveBeenCalledWith("signed_out");
    expect(mockForgetStudent).toHaveBeenCalledTimes(1);
    expect(mockRemoveStoredSession).toHaveBeenCalledTimes(1);
    // Google's sheet asks the next student on this phone who they are.
    expect(mockForgetGoogleAccount).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().status).toBe("signedOut");
  });

  test("the event is sent before the student is forgotten, so it is still theirs", async () => {
    const order: string[] = [];
    mockTrack.mockImplementation(() => order.push("track"));
    mockForgetStudent.mockImplementation(() => order.push("forget"));
    const { leaveAmbrace } = freshSession();

    await leaveAmbrace();

    expect(order).toEqual(["track", "forget"]);
  });

  test("a deleted account is counted as deleted, not as signed out", async () => {
    const { leaveAmbrace, useAuthStore } = freshSession();
    useAuthStore.getState().setStatus("signedIn");

    await leaveAmbrace({ deleted: true });

    expect(mockTrack).toHaveBeenCalledWith("account_deleted");
    expect(mockTrack).not.toHaveBeenCalledWith("signed_out");
    expect(mockForgetStudent).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().status).toBe("signedOut");
  });

  test("being signed out by an expired session is not counted as a choice", async () => {
    const { leaveAmbrace, useAuthStore } = freshSession();
    useAuthStore.getState().setStatus("signedIn");

    await leaveAmbrace({ forced: true });

    expect(mockTrack).not.toHaveBeenCalled();
    expect(mockForgetStudent).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().status).toBe("signedOut");
  });

  test("the student still leaves when a token cannot be removed, and that is counted", async () => {
    mockRemoveStoredSession.mockRejectedValue(new Error("keystore"));
    const { leaveAmbrace, useAuthStore } = freshSession();
    useAuthStore.getState().setStatus("signedIn");

    await expect(leaveAmbrace()).resolves.toBeUndefined();

    expect(mockTrack).toHaveBeenCalledWith("sign_out_incomplete");
    expect(mockForgetGoogleAccount).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().status).toBe("signedOut");
  });
});
