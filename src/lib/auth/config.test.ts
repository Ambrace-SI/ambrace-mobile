import {
  appRedirectUrl,
  buildAuthConfig,
  missingAuthSettings,
  readAuthEnvironment,
} from "@/lib/auth/config";
import { describeAuthError, isSignInCanceled } from "@/lib/auth/errors";
import {
  PASSWORD_RULES,
  isPasswordAcceptable,
  looksLikeEmail,
} from "@/lib/auth/password";

const ENVIRONMENT = {
  userPoolId: "ap-south-1_example",
  userPoolClientId: "client123",
  domain: "ambrace-dev.auth.ap-south-1.amazoncognito.com",
};

describe("sign-in configuration", () => {
  test("email and Google against the one user pool and the mobile client", () => {
    expect(buildAuthConfig(ENVIRONMENT, "dev")).toEqual({
      Auth: {
        Cognito: {
          userPoolId: "ap-south-1_example",
          userPoolClientId: "client123",
          loginWith: {
            email: true,
            oauth: {
              domain: "ambrace-dev.auth.ap-south-1.amazoncognito.com",
              scopes: ["openid", "email", "profile"],
              redirectSignIn: ["ambrace-dev://"],
              redirectSignOut: ["ambrace-dev://"],
              responseType: "code",
              providers: ["Google"],
            },
          },
        },
      },
    });
  });

  test("the store app comes back to its own scheme, never the test app's", () => {
    const oauth = buildAuthConfig(ENVIRONMENT, "prod").Auth?.Cognito.loginWith
      ?.oauth;
    expect(oauth?.redirectSignIn).toEqual(["ambrace://"]);
    expect(oauth?.redirectSignOut).toEqual(["ambrace://"]);
  });

  test.each(["dev", "prod"] as const)(
    "the %s return address is the scheme app.config.ts registers",
    (variant) => {
      const original = process.env.APP_VARIANT;
      process.env.APP_VARIANT = variant;
      try {
        jest.isolateModules(() => {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const appConfig = require("../../../app.config")
            .default as (context: { config: object }) => { scheme: string };
          expect(appRedirectUrl(variant)).toBe(
            `${appConfig({ config: {} }).scheme}://`,
          );
        });
      } finally {
        process.env.APP_VARIANT = original;
      }
    },
  );

  test("tolerates stray spaces and capitals around a pasted value", () => {
    const cognito = buildAuthConfig(
      {
        userPoolId: " ap-south-1_example ",
        userPoolClientId: "\tclient123 ",
        domain: " Ambrace-Dev.auth.ap-south-1.amazoncognito.com ",
      },
      "dev",
    ).Auth?.Cognito;

    expect(cognito?.userPoolId).toBe("ap-south-1_example");
    expect(cognito?.userPoolClientId).toBe("client123");
    expect(cognito?.loginWith?.oauth?.domain).toBe(
      "ambrace-dev.auth.ap-south-1.amazoncognito.com",
    );
  });

  test.each([
    "https://ambrace-dev.auth.ap-south-1.amazoncognito.com",
    "ambrace-dev.auth.ap-south-1.amazoncognito.com/",
    "ambrace-dev.auth.ap-south-1.amazoncognito.com/oauth2",
    "localhost",
  ])("refuses a domain that is not a bare host name: %s", (domain) => {
    expect(() => buildAuthConfig({ ...ENVIRONMENT, domain }, "dev")).toThrow(
      /EXPO_PUBLIC_COGNITO_DOMAIN must be a host name only/,
    );
  });

  test("names every missing setting instead of failing silently", () => {
    expect(missingAuthSettings(ENVIRONMENT)).toEqual([]);
    expect(
      missingAuthSettings({ ...ENVIRONMENT, userPoolClientId: "  " }),
    ).toEqual(["EXPO_PUBLIC_COGNITO_CLIENT_ID"]);
    expect(() => buildAuthConfig({}, "dev")).toThrow(
      /EXPO_PUBLIC_COGNITO_USER_POOL_ID, EXPO_PUBLIC_COGNITO_CLIENT_ID, EXPO_PUBLIC_COGNITO_DOMAIN/,
    );
  });

  test("reads the three settings the app is built with", () => {
    const original = { ...process.env };
    process.env.EXPO_PUBLIC_COGNITO_USER_POOL_ID = "ap-south-1_example";
    process.env.EXPO_PUBLIC_COGNITO_CLIENT_ID = "client123";
    process.env.EXPO_PUBLIC_COGNITO_DOMAIN =
      "ambrace-dev.auth.ap-south-1.amazoncognito.com";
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

  test("closing the Google tab is a choice, not an error", () => {
    expect(isSignInCanceled(named("OAuthSignInException", "canceled"))).toBe(
      true,
    );
    expect(
      isSignInCanceled(named("OAuthSignInException", "access_denied")),
    ).toBe(false);
    expect(isSignInCanceled(named("Canceled", "canceled"))).toBe(false);
    expect(isSignInCanceled("canceled")).toBe(false);
    expect(isSignInCanceled(null)).toBe(false);
  });

  test("a Google sign-in that came back with an error says to try again", () => {
    const problem = describeAuthError(
      named("OAuthSignInException", "invalid_request: redirect_mismatch"),
    );
    expect(problem.message).toMatch(/Google sign-in didn't finish/);
    expect(problem.message).not.toMatch(/redirect|invalid/);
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
