import { Amplify } from "aws-amplify";
import { fetchAuthSession } from "aws-amplify/auth";
import { cognitoUserPoolsTokenProvider } from "aws-amplify/auth/cognito";

import { createSecureKeyValue } from "@/lib/storage/secure-key-value";

import { buildAuthConfig, readAuthEnvironment } from "./config";

let configured = false;

/**
 * Points the Amplify library at our Cognito user pool. Safe to call often.
 *
 * Tokens are kept in the phone's keystore, not in plain app storage: the
 * refresh token keeps a student signed in for weeks and must not be readable
 * from a backup or by another app.
 */
export function configureAuth(): void {
  if (configured) return;
  Amplify.configure(buildAuthConfig(readAuthEnvironment()));
  cognitoUserPoolsTokenProvider.setKeyValueStorage(createSecureKeyValue());
  configured = true;
}

/**
 * The access token for API calls, or null when nobody is signed in.
 *
 * Called before every request rather than cached by us: the library hands back
 * the stored token while it is valid and quietly swaps in a fresh one when it
 * has expired, so a long viva never fails on a stale token.
 *
 * The backend accepts the access token only, never the ID token.
 */
export async function getAccessToken(): Promise<string | null> {
  try {
    configureAuth();
    const session = await fetchAuthSession();
    return session.tokens?.accessToken?.toString() ?? null;
  } catch {
    return null;
  }
}
