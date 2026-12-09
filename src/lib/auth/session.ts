import { signOut } from "aws-amplify/auth";
import { Hub } from "aws-amplify/utils";
import { create } from "zustand";

import { forgetStudent } from "@/lib/analytics/identity";
import { track } from "@/lib/analytics/events";

import { configureAuth, forgetStoredTokens, getAccessToken } from "./client";

export type AuthStatus = "checking" | "signedOut" | "signedIn";

type AuthState = {
  status: AuthStatus;
  setStatus: (status: AuthStatus) => void;
};

/** Whether someone is signed in on this phone. Screens route on it. */
export const useAuthStore = create<AuthState>((set) => ({
  status: "checking",
  setStatus: (status) => set({ status }),
}));

let watching = false;

/**
 * Reads the stored session once at launch and then follows the sign-in
 * library's own events, so a refresh token that has run out signs the
 * student out wherever they are.
 */
export function watchAuthSession(): void {
  if (watching) return;
  watching = true;
  configureAuth();

  Hub.listen("auth", ({ payload }) => {
    if (payload.event === "signedIn") {
      useAuthStore.getState().setStatus("signedIn");
    } else if (
      payload.event === "signedOut" ||
      payload.event === "tokenRefresh_failure"
    ) {
      // A session that ran out never passes through leaveAmbrace, and the
      // next student on this phone must not inherit this one's identity.
      forgetStudent();
      useAuthStore.getState().setStatus("signedOut");
    }
  });

  void getAccessToken().then((token) => {
    // A sign-in that finished while this was reading wins.
    if (useAuthStore.getState().status !== "checking") return;
    useAuthStore.getState().setStatus(token ? "signedIn" : "signedOut");
  });
}

/**
 * Signs out of this phone. Local state is cleared even when the network call
 * fails: a student who asked to leave must not stay signed in.
 *
 * After a Google sign-in the library also opens Cognito's sign-out page in a
 * Custom Tab, which ends Cognito's own session. It cannot sign the student
 * out of Google in Chrome: Google may still offer, or pick, that account
 * next time. If the student closes that tab first the library keeps the
 * tokens, so they are removed here regardless; Cognito's session then stays
 * in Chrome until it expires, and the library's "signed in with Google" mark
 * stays too, so the next sign-out on this phone opens that page once more
 * (harmless: it ends the leftover session).
 *
 * `forced` is a sign-out the student did not choose: it is not counted, and
 * no browser opens, because the server has already refused the session.
 * `deleted` counts it as the account being deleted rather than signed out.
 */
export async function leaveAmbrace(
  options: { forced?: boolean; deleted?: boolean } = {},
): Promise<void> {
  if (options.deleted) track("account_deleted");
  else if (!options.forced) track("signed_out");
  forgetStudent();
  if (!options.forced) {
    try {
      configureAuth();
      await signOut();
    } catch {
      // A failed network call or sign-out page; the tokens go below anyway.
    }
  }
  await forgetStoredTokens();
  useAuthStore.getState().setStatus("signedOut");
}
