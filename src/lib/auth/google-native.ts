import { requireOptionalNativeModule } from "expo";

/**
 * Android's own "Sign in with Google" sheet (Credential Manager), from the
 * app's native module in modules/ambrace-google-id. It slides up over the
 * app, so the student never leaves for a browser.
 *
 * All it gives back is a Google ID token made out to our server; see
 * google.ts for how that becomes an Ambrace session.
 */
type NativeGoogleId = {
  getIdToken(serverClientId: string): Promise<string>;
  clear(): Promise<void>;
};

/** Null in a build without the module (an older dev build, iOS). */
function nativeModule(): NativeGoogleId | null {
  return requireOptionalNativeModule<NativeGoogleId>("AmbraceGoogleId");
}

/**
 * The Google *web* OAuth client id of this environment: the one the Cognito
 * user pool uses for Google. A public identifier. Unset, the Google button
 * is not shown.
 */
function webClientId(): string {
  return process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() ?? "";
}

/** Whether this build can show Google's sheet at all. */
export function canUseGoogleSheet(): boolean {
  return nativeModule() !== null && webClientId() !== "";
}

export type GoogleSheetResult =
  | { status: "token"; idToken: string }
  /** The student closed the sheet: they chose to stop. */
  | { status: "canceled" }
  /** The sheet did not open or gave no token (no Google Play services, say). */
  | { status: "unavailable" };

export async function askGoogleForIdToken(): Promise<GoogleSheetResult> {
  const native = nativeModule();
  const clientId = webClientId();
  if (!native || !clientId) return { status: "unavailable" };
  try {
    return { status: "token", idToken: await native.getIdToken(clientId) };
  } catch (error) {
    const canceled =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ERR_GOOGLE_CANCELED";
    return { status: canceled ? "canceled" : "unavailable" };
  }
}

/**
 * Forgets which Google account was used, so the next student on this phone
 * is asked rather than signed in as the last one. Never fails.
 */
export async function forgetGoogleAccount(): Promise<void> {
  try {
    await nativeModule()?.clear();
  } catch {
    // Nothing remembered.
  }
}
