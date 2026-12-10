/**
 * The sign-in library is replaced by stand-ins. The module remembers that it
 * has been set up, so each test loads a fresh copy.
 */
const mockConfigure = jest.fn();
const mockFetchAuthSession = jest.fn();
const mockSetKeyValueStorage = jest.fn();
const mockSignOut = jest.fn();
const mockClearTokens = jest.fn();
const mockStorage = { name: "the phone's keystore" };

jest.mock("aws-amplify", () => ({
  Amplify: { configure: (...args: unknown[]) => mockConfigure(...args) },
}));
jest.mock("aws-amplify/auth", () => ({
  fetchAuthSession: () => mockFetchAuthSession(),
  signOut: () => mockSignOut(),
}));
jest.mock("aws-amplify/auth/cognito", () => ({
  cognitoUserPoolsTokenProvider: {
    setKeyValueStorage: (...args: unknown[]) => mockSetKeyValueStorage(...args),
    tokenOrchestrator: { clearTokens: () => mockClearTokens() },
  },
}));
jest.mock("@/lib/storage/secure-key-value", () => ({
  createSecureKeyValue: () => mockStorage,
}));

const SETTINGS = {
  EXPO_PUBLIC_COGNITO_USER_POOL_ID: "ap-south-1_example",
  EXPO_PUBLIC_COGNITO_CLIENT_ID: "client123",
};

const originalEnv = { ...process.env };

function freshClient(settings: Record<string, string> = SETTINGS) {
  for (const name of Object.keys(SETTINGS)) delete process.env[name];
  Object.assign(process.env, settings);
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("@/lib/auth/client") as typeof import("@/lib/auth/client");
}

beforeEach(() => {
  mockConfigure.mockReset();
  mockFetchAuthSession.mockReset();
  mockSetKeyValueStorage.mockReset();
  mockSignOut.mockReset().mockResolvedValue(undefined);
  mockClearTokens.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  process.env = { ...originalEnv };
});

describe("the access token used for API calls", () => {
  test("is the access token, never the ID token", async () => {
    mockFetchAuthSession.mockResolvedValue({
      tokens: {
        accessToken: { toString: () => "access-token" },
        idToken: { toString: () => "id-token" },
      },
    });
    const { getAccessToken } = freshClient();

    expect(await getAccessToken()).toBe("access-token");
  });

  test("is null when nobody is signed in", async () => {
    mockFetchAuthSession.mockResolvedValue({ tokens: undefined });
    const { getAccessToken } = freshClient();

    expect(await getAccessToken()).toBeNull();
  });

  test("is null, not an exception, when the session cannot be read", async () => {
    mockFetchAuthSession.mockRejectedValue(new Error("keystore locked"));
    const { getAccessToken } = freshClient();

    expect(await getAccessToken()).toBeNull();
  });

  test("is null when sign-in is not configured, instead of crashing the caller", async () => {
    const { getAccessToken } = freshClient({});

    expect(await getAccessToken()).toBeNull();
    expect(mockFetchAuthSession).not.toHaveBeenCalled();
  });

  test("is asked for afresh on every call, so an expired token is replaced", async () => {
    mockFetchAuthSession
      .mockResolvedValueOnce({
        tokens: { accessToken: { toString: () => "first" } },
      })
      .mockResolvedValueOnce({
        tokens: { accessToken: { toString: () => "refreshed" } },
      });
    const { getAccessToken } = freshClient();

    expect(await getAccessToken()).toBe("first");
    expect(await getAccessToken()).toBe("refreshed");
  });
});

describe("setting up the sign-in library on the phone", () => {
  test("happens once, with tokens kept in the keystore", () => {
    const { configureAuth } = freshClient();

    configureAuth();
    configureAuth();

    expect(mockConfigure).toHaveBeenCalledTimes(1);
    expect(mockConfigure.mock.calls[0][0].Auth.Cognito).toEqual({
      userPoolId: "ap-south-1_example",
      userPoolClientId: "client123",
      loginWith: { email: true },
    });
    expect(mockSetKeyValueStorage).toHaveBeenCalledTimes(1);
    expect(mockSetKeyValueStorage).toHaveBeenCalledWith(mockStorage);
  });

  test("names the missing setting when sign-in is not configured, and can be tried again", () => {
    const { configureAuth } = freshClient({
      EXPO_PUBLIC_COGNITO_USER_POOL_ID: "ap-south-1_example",
    });

    expect(() => configureAuth()).toThrow(/EXPO_PUBLIC_COGNITO_CLIENT_ID/);
    expect(mockConfigure).not.toHaveBeenCalled();
    expect(mockSetKeyValueStorage).not.toHaveBeenCalled();
  });
});

describe("removing whoever is signed in on this phone", () => {
  test("signs out, then removes the stored tokens and waits for it", async () => {
    const { removeStoredSession } = freshClient();

    await removeStoredSession();

    expect(mockSignOut.mock.invocationCallOrder[0]).toBeLessThan(
      mockClearTokens.mock.invocationCallOrder[0],
    );
  });

  test("still removes the tokens when the sign-out call fails (offline)", async () => {
    mockSignOut.mockRejectedValue(new Error("offline"));
    const { removeStoredSession } = freshClient();

    await expect(removeStoredSession()).resolves.toBeUndefined();

    expect(mockClearTokens).toHaveBeenCalledTimes(1);
  });

  test("fails when a token could not be removed, instead of passing for done", async () => {
    mockClearTokens.mockRejectedValue(new Error("keystore"));
    const { removeStoredSession } = freshClient();

    await expect(removeStoredSession()).rejects.toThrow("keystore");
  });

  test("a removal that failed is finished at the next launch, before anything is read", async () => {
    mockClearTokens.mockRejectedValueOnce(new Error("keystore"));
    const { removeStoredSession, finishRemovingStoredSession } = freshClient();
    await expect(removeStoredSession()).rejects.toThrow("keystore");

    await finishRemovingStoredSession();

    expect(mockClearTokens).toHaveBeenCalledTimes(2);
    // Done now, so later launches leave a new session alone.
    await finishRemovingStoredSession();
    expect(mockClearTokens).toHaveBeenCalledTimes(2);
  });

  test("a removal that fails again at launch says so", async () => {
    mockClearTokens.mockRejectedValue(new Error("keystore"));
    const { removeStoredSession, finishRemovingStoredSession } = freshClient();
    await expect(removeStoredSession()).rejects.toThrow("keystore");

    await expect(finishRemovingStoredSession()).rejects.toThrow("keystore");
  });

  test("a launch after an ordinary sign-out removes nothing", async () => {
    const { removeStoredSession, finishRemovingStoredSession } = freshClient();
    await removeStoredSession();

    await finishRemovingStoredSession();

    expect(mockClearTokens).toHaveBeenCalledTimes(1);
  });

  /** The plain app storage the fresh client is using. */
  function appStorage() {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const loaded = require("@react-native-async-storage/async-storage");
    return (loaded.default ?? loaded) as {
      getItem: jest.Mock;
      setItem: jest.Mock;
    };
  }

  test("a sign-out cut short by the app being closed is finished at the next launch", async () => {
    mockSignOut.mockReturnValueOnce(new Promise(() => undefined));
    const { removeStoredSession, finishRemovingStoredSession } = freshClient();
    // Never finishes: the app was closed while it was signing out.
    void removeStoredSession();
    await new Promise((resolve) => setImmediate(resolve));
    expect(mockClearTokens).not.toHaveBeenCalled();

    await finishRemovingStoredSession();

    expect(mockClearTokens).toHaveBeenCalledTimes(1);
  });

  test("if it cannot be told whether a removal is unfinished, the launch does not pass for clean", async () => {
    const { finishRemovingStoredSession } = freshClient();
    appStorage().getItem.mockRejectedValueOnce(new Error("storage"));

    await expect(finishRemovingStoredSession()).rejects.toThrow("storage");
  });

  test("the removal goes ahead, and still reports a failure, when it cannot be noted", async () => {
    const { removeStoredSession } = freshClient();
    appStorage().setItem.mockRejectedValue(new Error("disk full"));

    await expect(removeStoredSession()).resolves.toBeUndefined();
    expect(mockClearTokens).toHaveBeenCalledTimes(1);

    mockClearTokens.mockRejectedValue(new Error("keystore"));
    await expect(removeStoredSession()).rejects.toThrow("keystore");
  });
});
