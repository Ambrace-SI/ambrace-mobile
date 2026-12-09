import type { ResourcesConfig } from "aws-amplify";

import type { AppVariant } from "@/lib/config/env";

/**
 * Where sign-in lives. These are public identifiers, not secrets: the Cognito
 * app client has no secret. The app has its own client (the `mobile` one),
 * because only it may send a student back to the app's own address after
 * Google; the backend accepts access tokens from it and from the web client.
 */
export type AuthEnvironment = {
  userPoolId: string;
  userPoolClientId: string;
  /** The Cognito sign-in domain, a host name only: no https://, no path. */
  domain: string;
};

/**
 * Expo only inlines `process.env.EXPO_PUBLIC_*` when each variable is written
 * out in full, so they are read one by one rather than in a loop.
 */
export function readAuthEnvironment(): Partial<AuthEnvironment> {
  return {
    userPoolId: process.env.EXPO_PUBLIC_COGNITO_USER_POOL_ID,
    userPoolClientId: process.env.EXPO_PUBLIC_COGNITO_CLIENT_ID,
    domain: process.env.EXPO_PUBLIC_COGNITO_DOMAIN,
  };
}

const VARIABLE_NAMES: Record<keyof AuthEnvironment, string> = {
  userPoolId: "EXPO_PUBLIC_COGNITO_USER_POOL_ID",
  userPoolClientId: "EXPO_PUBLIC_COGNITO_CLIENT_ID",
  domain: "EXPO_PUBLIC_COGNITO_DOMAIN",
};

/** Names of the settings that are missing or blank. Empty means ready. */
export function missingAuthSettings(
  environment: Partial<AuthEnvironment>,
): string[] {
  return (Object.keys(VARIABLE_NAMES) as (keyof AuthEnvironment)[])
    .filter((key) => !environment[key]?.trim())
    .map((key) => VARIABLE_NAMES[key]);
}

/** A bare host name, like ambrace-dev.auth.ap-south-1.amazoncognito.com. */
const HOST_NAME = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

/**
 * Where Google (through Cognito) sends the student back: the app's own
 * scheme, set in app.config.ts. It must be listed, character for character,
 * on the Cognito mobile client for the same environment (backend
 * `mobile_callback_urls` / `mobile_logout_urls`).
 */
export function appRedirectUrl(variant: AppVariant): string {
  return variant === "prod" ? "ambrace://" : "ambrace-dev://";
}

/**
 * The Amplify configuration for our Cognito user pool.
 *
 * Fails loudly when a setting is missing or malformed: a sign-in screen that
 * silently does nothing is far harder to diagnose than an error naming the
 * variable.
 *
 * Email and password, plus Google through Cognito's hosted pages in a Chrome
 * Custom Tab (Google refuses sign-in inside an app's own web view). The code
 * flow with PKCE: Amplify sends the code challenge, so a stolen redirect
 * cannot be exchanged for tokens.
 */
export function buildAuthConfig(
  environment: Partial<AuthEnvironment>,
  variant: AppVariant,
): ResourcesConfig {
  const missing = missingAuthSettings(environment);
  if (missing.length > 0) {
    throw new Error(
      `Sign-in is not configured. Set ${missing.join(", ")} in .env.local.`,
    );
  }
  const { userPoolId, userPoolClientId, domain } =
    environment as AuthEnvironment;
  const host = domain.trim().toLowerCase();
  if (!HOST_NAME.test(host)) {
    throw new Error(
      `EXPO_PUBLIC_COGNITO_DOMAIN must be a host name only, like ambrace-dev.auth.ap-south-1.amazoncognito.com (got ${domain.trim()}).`,
    );
  }
  const redirect = appRedirectUrl(variant);

  return {
    Auth: {
      Cognito: {
        userPoolId: userPoolId.trim(),
        userPoolClientId: userPoolClientId.trim(),
        loginWith: {
          email: true,
          oauth: {
            domain: host,
            scopes: ["openid", "email", "profile"],
            redirectSignIn: [redirect],
            redirectSignOut: [redirect],
            responseType: "code",
            providers: ["Google"],
          },
        },
      },
    },
  };
}
