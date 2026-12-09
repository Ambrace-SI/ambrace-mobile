import { AxiosError, AxiosHeaders } from "axios";

/**
 * Deleting the account, between the button and the sign-in screen. The
 * server, the sign-in library and signing out are stand-ins; the notice for
 * the sign-in screen and the viva hand-over are the real stores.
 */
const mockDeleteMe = jest.fn();
const mockFetchAuthSession = jest.fn();
const mockLeaveAmbrace = jest.fn();

jest.mock("@/lib/api/me", () => ({ deleteMe: () => mockDeleteMe() }));
jest.mock("aws-amplify/auth", () => ({
  fetchAuthSession: (options: unknown) => mockFetchAuthSession(options),
}));
jest.mock("@/lib/auth/client", () => ({ configureAuth: jest.fn() }));
jest.mock("@/lib/auth/session", () => ({
  leaveAmbrace: (options: unknown) => mockLeaveAmbrace(options),
}));

type Modules = {
  account: typeof import("./delete-account");
  notice: typeof import("@/lib/auth/notice");
  launch: typeof import("@/lib/viva/launch");
};

/** Fresh modules each time: the one-at-a-time promise lives in one. */
function load(): Modules {
  jest.resetModules();
  /* eslint-disable @typescript-eslint/no-require-imports */
  return {
    account: require("./delete-account"),
    notice: require("@/lib/auth/notice"),
    launch: require("@/lib/viva/launch"),
  };
  /* eslint-enable @typescript-eslint/no-require-imports */
}

/** A failed request; with no status, the server never answered. */
function failure(status?: number) {
  return new AxiosError(
    "failed",
    status ? undefined : "ECONNABORTED",
    undefined,
    undefined,
    status
      ? {
          status,
          statusText: "",
          data: {},
          headers: {},
          config: { headers: new AxiosHeaders() },
        }
      : undefined,
  );
}

const FRESH = { tokens: { accessToken: { toString: () => "fresh" } } };

beforeEach(() => {
  for (const mock of [mockDeleteMe, mockFetchAuthSession, mockLeaveAmbrace])
    mock.mockReset();
  mockDeleteMe.mockResolvedValue(undefined);
  mockFetchAuthSession.mockResolvedValue(FRESH);
  mockLeaveAmbrace.mockResolvedValue(undefined);
});

describe("when the server deletes the account", () => {
  test("the phone signs out, counted as deleted, and sign-in is told why", async () => {
    const { account, notice } = load();

    await expect(account.deleteAccount()).resolves.toBe("deleted");

    expect(mockDeleteMe).toHaveBeenCalledTimes(1);
    expect(mockLeaveAmbrace).toHaveBeenCalledWith({ deleted: true });
    expect(notice.useSignInNotice.getState().notice).toBe("account-deleted");
  });

  test("what the app held for the next viva is cleared before signing out", async () => {
    const { account, launch } = load();
    launch.useVivaLaunch.setState({
      launch: {
        kind: "practice",
        selection: {} as never,
      },
      lastError: "The connection dropped.",
    });
    let heldWhenLeaving: unknown = "unset";
    mockLeaveAmbrace.mockImplementation(async () => {
      const { launch: held, lastError } = launch.useVivaLaunch.getState();
      heldWhenLeaving = { held, lastError };
    });

    await account.deleteAccount();

    expect(heldWhenLeaving).toEqual({ held: null, lastError: null });
  });

  test("pressing again while it runs sends nothing more", async () => {
    let finish: () => void = () => undefined;
    mockDeleteMe.mockReturnValue(new Promise<void>((done) => (finish = done)));
    const { account } = load();

    const first = account.deleteAccount();
    const second = account.deleteAccount();
    finish();

    expect(second).toBe(first);
    await first;
    expect(mockDeleteMe).toHaveBeenCalledTimes(1);
    expect(mockLeaveAmbrace).toHaveBeenCalledTimes(1);
  });

  test("the next account signed in on the same phone sends its own deletion", async () => {
    // One module for both: signing out does not restart the app.
    const { account } = load();

    await expect(account.deleteAccount()).resolves.toBe("deleted");
    await expect(account.deleteAccount()).resolves.toBe("deleted");

    expect(mockDeleteMe).toHaveBeenCalledTimes(2);
    expect(mockLeaveAmbrace).toHaveBeenCalledTimes(2);
  });

  test("an account that only had to sign in again can delete afterwards", async () => {
    mockDeleteMe.mockRejectedValueOnce(failure(401));
    mockFetchAuthSession.mockRejectedValueOnce(new Error("refresh revoked"));
    const { account } = load();

    await expect(account.deleteAccount()).resolves.toBe("session-ended");
    await expect(account.deleteAccount()).resolves.toBe("deleted");

    expect(mockDeleteMe).toHaveBeenCalledTimes(2);
  });

  test("finishing a deletion the server already marked is not counted again", async () => {
    const { account, notice } = load();

    await expect(account.deleteAccount({ resuming: true })).resolves.toBe(
      "deleted",
    );

    expect(mockDeleteMe).toHaveBeenCalledTimes(1);
    expect(mockLeaveAmbrace).toHaveBeenCalledWith({ forced: true });
    expect(notice.useSignInNotice.getState().notice).toBe("account-deleted");
  });

  test("finishing while the student's own deletion runs joins it instead of racing it", async () => {
    let finish: () => void = () => undefined;
    mockDeleteMe.mockReturnValue(new Promise<void>((done) => (finish = done)));
    const { account } = load();

    const own = account.deleteAccount();
    const finishing = account.deleteAccount({ resuming: true });
    finish();

    expect(finishing).toBe(own);
    await own;
    expect(mockDeleteMe).toHaveBeenCalledTimes(1);
    expect(mockLeaveAmbrace).toHaveBeenCalledTimes(1);
    expect(mockLeaveAmbrace).toHaveBeenCalledWith({ deleted: true });
  });
});

describe("when it fails, nothing on the phone changes", () => {
  test.each([
    ["offline or timed out", undefined, "offline"],
    ["the server is busy", 503, "server"],
    ["the server failed", 500, "server"],
    ["too many tries", 429, "too-many"],
  ] as const)("%s", async (_, status, problem) => {
    mockDeleteMe.mockRejectedValue(failure(status));
    const { account, notice } = load();

    const error = await account
      .deleteAccount()
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(account.AccountDeletionFailed);
    expect(
      (error as InstanceType<typeof account.AccountDeletionFailed>).problem,
    ).toBe(problem);
    expect(mockLeaveAmbrace).not.toHaveBeenCalled();
    expect(notice.useSignInNotice.getState().notice).toBeNull();
  });

  test("a retry after a failure sends the request again", async () => {
    mockDeleteMe.mockRejectedValueOnce(failure(503));
    const { account } = load();

    await account.deleteAccount().catch(() => undefined);
    await expect(account.deleteAccount()).resolves.toBe("deleted");

    expect(mockDeleteMe).toHaveBeenCalledTimes(2);
  });
});

describe("when the session is refused", () => {
  test("it is renewed once and the request sent again", async () => {
    mockDeleteMe.mockRejectedValueOnce(failure(401));
    const { account } = load();

    await expect(account.deleteAccount()).resolves.toBe("deleted");

    expect(mockFetchAuthSession).toHaveBeenCalledWith({ forceRefresh: true });
    expect(mockDeleteMe).toHaveBeenCalledTimes(2);
  });

  test("if it cannot be renewed, the student signs in again, told why, and nothing is counted", async () => {
    mockDeleteMe.mockRejectedValue(failure(401));
    mockFetchAuthSession.mockRejectedValue(new Error("refresh token revoked"));
    const { account, notice } = load();

    await expect(account.deleteAccount()).resolves.toBe("session-ended");

    expect(mockDeleteMe).toHaveBeenCalledTimes(1);
    expect(mockLeaveAmbrace).toHaveBeenCalledWith({ forced: true });
    expect(notice.useSignInNotice.getState().notice).toBe("session-ended");
  });

  test("a renewed session that is refused too is not tried a third time", async () => {
    mockDeleteMe.mockRejectedValue(failure(401));
    const { account } = load();

    await expect(account.deleteAccount()).resolves.toBe("session-ended");

    expect(mockDeleteMe).toHaveBeenCalledTimes(2);
  });

  test("a renewal that hands back no token counts as ended", async () => {
    mockDeleteMe.mockRejectedValue(failure(401));
    mockFetchAuthSession.mockResolvedValue({ tokens: undefined });
    const { account } = load();

    await expect(account.deleteAccount()).resolves.toBe("session-ended");
    expect(mockDeleteMe).toHaveBeenCalledTimes(1);
  });
});

describe("telling a deleted account from an ended session", () => {
  const response = (status: number, data: unknown) =>
    new AxiosError("failed", undefined, undefined, undefined, {
      status,
      statusText: "",
      data,
      headers: {},
      config: { headers: new AxiosHeaders() },
    });

  test("only a 401 that says ACCOUNT_DELETED counts", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { isAccountDeletedError } = require("@/lib/api/errors");

    expect(
      isAccountDeletedError(
        response(401, { detail: { code: "ACCOUNT_DELETED" } }),
      ),
    ).toBe(true);
    expect(
      isAccountDeletedError(response(401, { detail: "Not authenticated" })),
    ).toBe(false);
    expect(
      isAccountDeletedError(
        response(503, { detail: { code: "ACCOUNT_DELETED" } }),
      ),
    ).toBe(false);
    expect(isAccountDeletedError(new Error("x"))).toBe(false);
  });
});
