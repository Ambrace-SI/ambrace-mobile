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

/** Longer than anyone takes to pick an account, even adding one first. */
const SHEET_TIMEOUT_MS = 3 * 60 * 1000;

export async function askGoogleForIdToken(): Promise<GoogleSheetResult> {
  const native = nativeModule();
  const clientId = webClientId();
  if (!native || !clientId) return { status: "unavailable" };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // A sheet that never answers (its screen was destroyed under it) must
    // not leave sign-in marked as running for good.
    const idToken = await Promise.race([
      native.getIdToken(clientId),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("timeout")),
          SHEET_TIMEOUT_MS,
        );
      }),
    ]);
    return { status: "token", idToken };
  } catch (error) {
    const canceled =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ERR_GOOGLE_CANCELED";
    return { status: canceled ? "canceled" : "unavailable" };
  } finally {
    clearTimeout(timer);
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
