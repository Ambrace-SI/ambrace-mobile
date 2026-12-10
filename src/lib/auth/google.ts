import { confirmSignIn, signIn, signOut } from "aws-amplify/auth";

import { track } from "@/lib/analytics/events";
import { routeGoogleSignIn } from "@/lib/api/auth";
import { httpStatus } from "@/lib/api/errors";

import { configureAuth } from "./client";
import { authErrorName } from "./errors";
import { askGoogleForIdToken } from "./google-native";
import { useAuthStore } from "./session";

export type GoogleSignInOutcome =
  | { status: "signed-in" }
  | { status: "canceled" }
  | { status: "failed"; message: string };

const TRY_AGAIN = "Google sign-in didn't finish. Please try again.";
const NO_SHEET =
  "Google sign-in didn't open. Try again, or use your email and password.";
const USE_PASSWORD =
  "Google sign-in isn't available for this account. Use your email and password instead.";
const OFFLINE = "We can't reach Ambrace. Check your connection and try again.";

let running: Promise<GoogleSignInOutcome> | null = null;

/**
 * "Continue with Google", without leaving the app.
 *
 * 1. Android's own Google sheet slides up over the app and hands back a
 *    Google ID token made out to our server.
 * 2. The server says which account that Google account belongs to, creating
 *    one for a new student.
 * 3. Cognito's custom sign-in is given the same token, checks it itself, and
 *    issues our tokens.
 *
 * A new Google user has no profile yet, so the app's layout sends them to
 * onboarding exactly as it does after an email sign-up.
 *
 * Only one at a time: a second tap joins the sign-in already open.
 */
export function continueWithGoogle(
  from: "sign_in" | "sign_up",
): Promise<GoogleSignInOutcome> {
  running ??= run(from).finally(() => {
    running = null;
  });
  return running;
}

async function run(from: "sign_in" | "sign_up"): Promise<GoogleSignInOutcome> {
  track("google_sign_in_started", { from });
  const sheet = await askGoogleForIdToken();
  if (sheet.status === "canceled") {
    track("sign_in_failed", { method: "google", reason: "canceled" });
    return { status: "canceled" };
  }
  if (sheet.status === "unavailable")
    return failed("sheet_unavailable", NO_SHEET);

  let username: string;
  try {
    username = (await routeGoogleSignIn(sheet.idToken)).username;
  } catch (error) {
    const status = httpStatus(error);
    if (status === undefined) return failed("server_unreachable", OFFLINE);
    // 409: the server will not match this Google account to an account.
    // 404: Google sign-in is switched off on the server.
    return failed(
      `server_${status}`,
      status === 409 || status === 404 ? USE_PASSWORD : TRY_AGAIN,
    );
  }

  try {
    configureAuth();
    // Tokens left on this phone by someone else must not become this
    // sign-in: start from nobody.
    await signOut();
    const { nextStep } = await signIn({
      username,
      options: { authFlowType: "CUSTOM_WITHOUT_SRP" },
    });
    if (nextStep.signInStep !== "CONFIRM_SIGN_IN_WITH_CUSTOM_CHALLENGE") {
      return failed("unexpected_step", TRY_AGAIN);
    }
    const { isSignedIn } = await confirmSignIn({
      challengeResponse: sheet.idToken,
    });
    if (!isSignedIn) return failed("not_signed_in", TRY_AGAIN);
  } catch (error) {
    const name = authErrorName(error);
    return failed(name, name === "NetworkError" ? OFFLINE : TRY_AGAIN);
  }
  track("signed_in", { method: "google" });
  useAuthStore.getState().setStatus("signedIn");
  return { status: "signed-in" };
}

/** `reason` is a fixed word or an error's name, never a message. */
function failed(reason: string, message: string): GoogleSignInOutcome {
  track("sign_in_failed", { method: "google", reason });
  return { status: "failed", message };
}
