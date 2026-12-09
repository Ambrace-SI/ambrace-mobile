import { signInWithRedirect } from "aws-amplify/auth";

import { track } from "@/lib/analytics/events";

import { configureAuth } from "./client";
import { authErrorName, describeAuthError, isSignInCanceled } from "./errors";
import { useAuthStore } from "./session";

export type GoogleSignInOutcome =
  | { status: "signed-in" }
  | { status: "canceled" }
  | { status: "failed"; message: string };

let running: Promise<GoogleSignInOutcome> | null = null;

/** Whether a Google sign-in is waiting for its trip back right now. */
export function isGoogleSignInRunning(): boolean {
  return running !== null;
}

/**
 * "Continue with Google": Cognito's hosted page sends the student straight
 * on to Google in a Chrome Custom Tab, then back to the app's own address,
 * where the library swaps the code for tokens (with PKCE). On React Native
 * the call waits for that whole round trip.
 *
 * A new Google user has no profile yet, so the app's layout sends them to
 * onboarding exactly as it does after an email sign-up.
 *
 * Only one at a time: a second tap joins the sign-in already open rather than
 * opening a second tab whose state would not match.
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
  try {
    configureAuth();
    await signInWithRedirect({ provider: "Google" });
    track("signed_in", { method: "google" });
  } catch (error) {
    if (isSignInCanceled(error)) {
      track("sign_in_failed", { method: "google", reason: "canceled" });
      return { status: "canceled" };
    }
    const problem = describeAuthError(error);
    // Already signed in on this phone (a sign-in that finished elsewhere in
    // the app): nothing to do but go in.
    if (problem.action !== "already-signed-in") {
      track("sign_in_failed", {
        method: "google",
        reason: authErrorName(error),
      });
      return { status: "failed", message: problem.message };
    }
  }
  useAuthStore.getState().setStatus("signedIn");
  return { status: "signed-in" };
}
