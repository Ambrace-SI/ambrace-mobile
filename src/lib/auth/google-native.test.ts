/**
 * The wrapper round the native Google sheet. The native module is a stand-in;
 * what matters is that every way it can end becomes one of three plain
 * results, and that nothing here ever throws.
 */
const mockGetIdToken = jest.fn();
const mockClear = jest.fn();
let mockModule: object | null = null;

jest.mock("expo", () => ({
  requireOptionalNativeModule: () => mockModule,
}));

// eslint-disable-next-line import/first -- the mock above must come first
import * as google from "@/lib/auth/google-native";

function load(options: { module?: boolean; clientId?: string } = {}) {
  mockModule =
    (options.module ?? true)
      ? { getIdToken: mockGetIdToken, clear: mockClear }
      : null;
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID =
    options.clientId ?? "web.apps.googleusercontent.com";
  return google;
}

beforeEach(() => {
  mockGetIdToken.mockReset();
  mockClear.mockReset();
});

afterAll(() => {
  delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
});

test("the token is asked for our server's Google client", async () => {
  mockGetIdToken.mockResolvedValue("id-token");
  const sheet = load({ clientId: "  web.apps.googleusercontent.com " });

  expect(sheet.canUseGoogleSheet()).toBe(true);
  await expect(sheet.askGoogleForIdToken()).resolves.toEqual({
    status: "token",
    idToken: "id-token",
  });
  expect(mockGetIdToken).toHaveBeenCalledWith("web.apps.googleusercontent.com");
});

test("closing the sheet is a choice, not a fault", async () => {
  mockGetIdToken.mockRejectedValue(
    Object.assign(new Error("closed"), { code: "ERR_GOOGLE_CANCELED" }),
  );

  await expect(load().askGoogleForIdToken()).resolves.toEqual({
    status: "canceled",
  });
});

test.each([
  Object.assign(new Error("no play services"), {
    code: "ERR_GOOGLE_UNAVAILABLE",
  }),
  new Error("anything else"),
  "not even an error",
])("any other failure means the sheet is unavailable", async (error) => {
  mockGetIdToken.mockRejectedValue(error);

  await expect(load().askGoogleForIdToken()).resolves.toEqual({
    status: "unavailable",
  });
});

test.each([
  ["a build without the native module", { module: false }],
  ["no Google client id", { clientId: "  " }],
])("%s means the sheet cannot be used", async (_name, options) => {
  const sheet = load(options);

  expect(sheet.canUseGoogleSheet()).toBe(false);
  await expect(sheet.askGoogleForIdToken()).resolves.toEqual({
    status: "unavailable",
  });
  expect(mockGetIdToken).not.toHaveBeenCalled();
});

test("forgetting the Google account never fails", async () => {
  mockClear.mockRejectedValue(new Error("no provider"));
  await expect(load().forgetGoogleAccount()).resolves.toBeUndefined();
  expect(mockClear).toHaveBeenCalled();

  await expect(
    load({ module: false }).forgetGoogleAccount(),
  ).resolves.toBeUndefined();
});

test("a sheet that never answers ends as unavailable instead of hanging for good", async () => {
  jest.useFakeTimers();
  try {
    mockGetIdToken.mockReturnValue(new Promise(() => undefined));
    const asked = load().askGoogleForIdToken();

    await jest.advanceTimersByTimeAsync(3 * 60 * 1000);

    await expect(asked).resolves.toEqual({ status: "unavailable" });
  } finally {
    jest.useRealTimers();
  }
});
