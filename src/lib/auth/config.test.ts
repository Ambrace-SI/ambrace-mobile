import {
  buildAuthConfig,
  missingAuthSettings,
  readAuthEnvironment,
} from "@/lib/auth/config";
import { describeAuthError } from "@/lib/auth/errors";
import {
  PASSWORD_RULES,
  isPasswordAcceptable,
  looksLikeEmail,
} from "@/lib/auth/password";

const ENVIRONMENT = {
  userPoolId: "ap-south-1_example",
  userPoolClientId: "client123",
};

describe("sign-in configuration", () => {
  test("signs in with email against the one user pool and client", () => {
    expect(buildAuthConfig(ENVIRONMENT)).toEqual({
      Auth: {
        Cognito: {
          userPoolId: "ap-south-1_example",
          userPoolClientId: "client123",
          loginWith: { email: true },
        },
      },
    });
  });

  test("tolerates stray spaces around a pasted value", () => {
    const cognito = buildAuthConfig({
      userPoolId: " ap-south-1_example ",
      userPoolClientId: "\tclient123 ",
    }).Auth?.Cognito;

    expect(cognito?.userPoolId).toBe("ap-south-1_example");
    expect(cognito?.userPoolClientId).toBe("client123");
  });

  test("names every missing setting instead of failing silently", () => {
    expect(missingAuthSettings(ENVIRONMENT)).toEqual([]);
    expect(
      missingAuthSettings({ ...ENVIRONMENT, userPoolClientId: "  " }),
    ).toEqual(["EXPO_PUBLIC_COGNITO_CLIENT_ID"]);
    expect(() => buildAuthConfig({})).toThrow(
      /EXPO_PUBLIC_COGNITO_USER_POOL_ID, EXPO_PUBLIC_COGNITO_CLIENT_ID/,
    );
  });

  test("reads the two settings the app is built with", () => {
    const original = { ...process.env };
    process.env.EXPO_PUBLIC_COGNITO_USER_POOL_ID = "ap-south-1_example";
    process.env.EXPO_PUBLIC_COGNITO_CLIENT_ID = "client123";
    try {
      expect(readAuthEnvironment()).toEqual(ENVIRONMENT);
    } finally {
      process.env = original;
    }
  });
});

describe("sign-in error messages", () => {
  const named = (name: string, message = "") => ({ name, message });

  test("a wrong password and an unknown email read exactly the same", () => {
    const wrongPassword = describeAuthError(named("NotAuthorizedException"));
    const unknownEmail = describeAuthError(named("UserNotFoundException"));

    expect(wrongPassword.message).toBe(unknownEmail.message);
    expect(wrongPassword.message).not.toMatch(/exist|registered|no account/i);
  });

  test("an unconfirmed account is sent to enter its code", () => {
    expect(describeAuthError(named("UserNotConfirmedException")).action).toBe(
      "confirm-email",
    );
  });

  test("a rejected password explains the rules", () => {
    const fromPolicy = describeAuthError(
      named(
        "InvalidParameterException",
        "Password did not conform with policy",
      ),
    );
    expect(fromPolicy.message).toMatch(/8 characters/);
  });

  test("losing the connection is described as that, not as our fault", () => {
    expect(describeAuthError(new TypeError("Failed to fetch")).message).toMatch(
      /connection/,
    );
  });

  test("an unfamiliar error never shows the provider's own wording", () => {
    const problem = describeAuthError(
      named("InternalErrorException", "User pool client abc does not exist"),
    );
    expect(problem.message).not.toMatch(/pool|client|abc/);
  });

  test.each([null, undefined, "boom", 42])(
    "%j still produces a message",
    (thrown) => {
      expect(describeAuthError(thrown).message.length).toBeGreaterThan(0);
    },
  );
});

describe("password rules", () => {
  test("match the user pool policy: 8 characters with upper, lower and a number", () => {
    expect(PASSWORD_RULES.map((rule) => rule.id)).toEqual([
      "length",
      "uppercase",
      "lowercase",
      "number",
    ]);
    expect(isPasswordAcceptable("Abcdefg1")).toBe(true);
  });

  test.each(["Abcdef1", "abcdefg1", "ABCDEFG1", "Abcdefgh"])(
    "%s is refused",
    (password) => {
      expect(isPasswordAcceptable(password)).toBe(false);
    },
  );

  test("email check catches obvious slips without being strict", () => {
    expect(looksLikeEmail(" asha@example.com ")).toBe(true);
    expect(looksLikeEmail("asha@example")).toBe(false);
    expect(looksLikeEmail("asha example.com")).toBe(false);
    expect(looksLikeEmail("")).toBe(false);
  });
});
