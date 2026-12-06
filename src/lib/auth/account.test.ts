import { fetchAuthSession, updatePassword } from "aws-amplify/auth";

import { changePassword, getSignInAccount } from "@/lib/auth/account";
import { configureAuth } from "@/lib/auth/client";
import { authErrorName } from "@/lib/auth/errors";
import {
  HOME_PATH,
  joinPath,
  reportPath,
  SIGN_IN_PATH,
  studentGroupPath,
  VIVA_PATH,
} from "@/lib/auth/routes";

jest.mock("aws-amplify/auth", () => ({
  fetchAuthSession: jest.fn(),
  updatePassword: jest.fn(),
}));
jest.mock("@/lib/auth/client", () => ({ configureAuth: jest.fn() }));

const session = jest.mocked(fetchAuthSession);
const update = jest.mocked(updatePassword);

/** A session whose ID token carries these claims. */
const sessionWith = (claims: Record<string, unknown>) =>
  ({ tokens: { idToken: { payload: claims } } }) as never;

beforeEach(() => jest.resetAllMocks());

describe("reading how the student signs in", () => {
  test("an email-and-password account has a password of ours", async () => {
    session.mockResolvedValue(sessionWith({ email: "student@example.test" }));

    expect(await getSignInAccount()).toEqual({
      email: "student@example.test",
      method: "password",
    });
    expect(configureAuth).toHaveBeenCalled();
  });

  test("an account that came from Google does not", async () => {
    session.mockResolvedValue(
      sessionWith({
        email: "student@example.test",
        identities: [{ providerName: "Google" }],
      }),
    );

    expect((await getSignInAccount()).method).toBe("google");
  });

  test.each([
    ["an empty list of other sign-ins", { identities: [] }],
    ["something that is not a list", { identities: "Google" }],
  ])("%s is not taken for Google", async (_, claims) => {
    session.mockResolvedValue(sessionWith(claims));

    expect((await getSignInAccount()).method).toBe("password");
  });

  test.each([
    ["missing", {}],
    ["empty", { email: "" }],
    ["not text", { email: 42 }],
  ])("an email that is %s is reported as none", async (_, claims) => {
    session.mockResolvedValue(sessionWith(claims));

    expect((await getSignInAccount()).email).toBeNull();
  });

  test("with nobody signed in there is no account to describe", async () => {
    session.mockResolvedValue({} as never);

    await expect(getSignInAccount()).rejects.toThrow("Nobody is signed in.");
  });
});

describe("changing the password", () => {
  test("hands the sign-in service the current password and the new one", async () => {
    update.mockResolvedValue(undefined);

    await changePassword("old-test-password", "new-test-password");

    expect(configureAuth).toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith({
      oldPassword: "old-test-password",
      newPassword: "new-test-password",
    });
  });

  test("a refusal is passed on for the screen to explain", async () => {
    const refusal = { name: "NotAuthorizedException" };
    update.mockRejectedValue(refusal);

    await expect(changePassword("a", "b")).rejects.toBe(refusal);
  });
});

describe("naming a sign-in failure for analytics", () => {
  test("uses the service's own name, never its message", () => {
    expect(
      authErrorName({
        name: "NotAuthorizedException",
        message: "Incorrect username or password for student@example.test",
      }),
    ).toBe("NotAuthorizedException");
  });

  test.each([
    ["nothing", null],
    ["text", "failed"],
    ["an object with no name", { message: "failed" }],
    ["an empty name", { name: "" }],
  ])("%s is Unknown", (_, error) => {
    expect(authErrorName(error)).toBe("Unknown");
  });
});

describe("screen addresses", () => {
  test("the fixed screens", () => {
    expect([HOME_PATH, SIGN_IN_PATH, VIVA_PATH]).toEqual([
      "/",
      "/sign-in",
      "/viva",
    ]);
  });

  test("a report, a group and an invite carry their id, escaped", () => {
    expect(reportPath("session 1")).toBe("/report/session%201");
    expect(studentGroupPath("g/1")).toBe("/group/g%2F1");
    expect(joinPath("K7QX2M")).toBe("/join?code=K7QX2M");
    expect(joinPath("a&b=c")).toBe("/join?code=a%26b%3Dc");
  });
});
