import type { ResourcesConfig } from "aws-amplify";

/**
 * Where sign-in lives. These are public identifiers, not secrets: the Cognito
 * app client has no secret. The app has its own client (the `mobile` one) on
 * the web app's user pool; the backend accepts access tokens from both.
 */
export type AuthEnvironment = {
  userPoolId: string;
  userPoolClientId: string;
};

/**
 * Expo only inlines `process.env.EXPO_PUBLIC_*` when each variable is written
 * out in full, so they are read one by one rather than in a loop.
 */
export function readAuthEnvironment(): Partial<AuthEnvironment> {
  return {
    userPoolId: process.env.EXPO_PUBLIC_COGNITO_USER_POOL_ID,
    userPoolClientId: process.env.EXPO_PUBLIC_COGNITO_CLIENT_ID,
  };
}

const VARIABLE_NAMES: Record<keyof AuthEnvironment, string> = {
  userPoolId: "EXPO_PUBLIC_COGNITO_USER_POOL_ID",
  userPoolClientId: "EXPO_PUBLIC_COGNITO_CLIENT_ID",
};

/** Names of the settings that are missing or blank. Empty means ready. */
export function missingAuthSettings(
  environment: Partial<AuthEnvironment>,
): string[] {
  return (Object.keys(VARIABLE_NAMES) as (keyof AuthEnvironment)[])
    .filter((key) => !environment[key]?.trim())
    .map((key) => VARIABLE_NAMES[key]);
}

/**
 * The Amplify configuration for our Cognito user pool.
 *
 * Fails loudly when a setting is missing: a sign-in screen that silently does
 * nothing is far harder to diagnose than an error naming the variable.
 *
 * No hosted pages or redirect addresses: the app never opens a browser.
 * Google sign-in goes through Cognito's custom flow (google.ts).
 */
export function buildAuthConfig(
  environment: Partial<AuthEnvironment>,
): ResourcesConfig {
  const missing = missingAuthSettings(environment);
  if (missing.length > 0) {
    throw new Error(
      `Sign-in is not configured. Set ${missing.join(", ")} in .env.local.`,
    );
  }
  const { userPoolId, userPoolClientId } = environment as AuthEnvironment;

  return {
    Auth: {
      Cognito: {
        userPoolId: userPoolId.trim(),
        userPoolClientId: userPoolClientId.trim(),
        loginWith: { email: true },
      },
    },
  };
}
