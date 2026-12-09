/**
 * The sign-in library is replaced by stand-ins. The module remembers that it
 * has been set up, so each test loads a fresh copy.
 */
const mockConfigure = jest.fn();
const mockFetchAuthSession = jest.fn();
const mockSetKeyValueStorage = jest.fn();
const mockClearTokens = jest.fn();
const mockStorage = { name: "the phone's keystore" };

jest.mock("aws-amplify", () => ({
  Amplify: { configure: (...args: unknown[]) => mockConfigure(...args) },
}));
jest.mock("aws-amplify/auth", () => ({
  fetchAuthSession: () => mockFetchAuthSession(),
}));
jest.mock("aws-amplify/auth/cognito", () => ({
  cognitoUserPoolsTokenProvider: {
    setKeyValueStorage: (...args: unknown[]) => mockSetKeyValueStorage(...args),
    tokenOrchestrator: { clearTokens: () => mockClearTokens() },
  },
}));
jest.mock("@/lib/config/env", () => ({ readAppVariant: () => "dev" }));
jest.mock("@/lib/storage/secure-key-value", () => ({
  createSecureKeyValue: () => mockStorage,
}));

const SETTINGS = {
  EXPO_PUBLIC_COGNITO_USER_POOL_ID: "ap-south-1_example",
  EXPO_PUBLIC_COGNITO_CLIENT_ID: "client123",
  EXPO_PUBLIC_COGNITO_DOMAIN: "ambrace-dev.auth.ap-south-1.amazoncognito.com",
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
  mockClearTokens.mockReset();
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
    expect(mockConfigure.mock.calls[0][0].Auth.Cognito).toMatchObject({
      userPoolId: "ap-south-1_example",
      userPoolClientId: "client123",
      loginWith: {
        email: true,
        oauth: {
          domain: "ambrace-dev.auth.ap-south-1.amazoncognito.com",
          redirectSignIn: ["ambrace-dev://"],
          redirectSignOut: ["ambrace-dev://"],
          providers: ["Google"],
        },
      },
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

describe("forgetting the tokens without asking anyone", () => {
  test("clears the stored tokens", async () => {
    mockClearTokens.mockResolvedValue(undefined);
    const { forgetStoredTokens } = freshClient();

    await forgetStoredTokens();

    expect(mockClearTokens).toHaveBeenCalledTimes(1);
  });

  test("never throws, even when the keystore cannot be reached", async () => {
    mockClearTokens.mockRejectedValue(new Error("keystore locked"));
    const { forgetStoredTokens } = freshClient();

    await expect(forgetStoredTokens()).resolves.toBeUndefined();
  });

  test("never throws when sign-in is not configured", async () => {
    const { forgetStoredTokens } = freshClient({});

    await expect(forgetStoredTokens()).resolves.toBeUndefined();
    expect(mockClearTokens).not.toHaveBeenCalled();
  });
});
