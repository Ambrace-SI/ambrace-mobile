import { Hub } from "aws-amplify/utils";
import { create } from "zustand";

import { forgetStudent } from "@/lib/analytics/identity";
import { track } from "@/lib/analytics/events";

import {
  configureAuth,
  finishRemovingStoredSession,
  getAccessToken,
  removeStoredSession,
} from "./client";
import { forgetGoogleAccount } from "./google-native";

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
      // (Clearing the phone before a sign-in also reports "signed out",
      // with nobody to forget.)
      if (useAuthStore.getState().status !== "signedOut") forgetStudent();
      useAuthStore.getState().setStatus("signedOut");
    }
  });

  // A sign-out that did not finish removing its tokens is finished first. If
  // it cannot be, or it cannot be told whether one is unfinished, the tokens
  // are not read: whoever left stays signed out.
  const storedToken = finishRemovingStoredSession().then(
    getAccessToken,
    () => null,
  );
  void storedToken.then((token) => {
    // A sign-in that finished while this was reading wins.
    if (useAuthStore.getState().status !== "checking") return;
    useAuthStore.getState().setStatus(token ? "signedIn" : "signedOut");
  });
}

/**
 * Signs out of this phone. The student is shown as signed out even when the
 * network call fails: someone who asked to leave must not stay signed in.
 *
 * `forced` is a sign-out the student did not choose, which is not counted.
 * `deleted` counts it as the account being deleted rather than signed out.
 */
export async function leaveAmbrace(
  options: { forced?: boolean; deleted?: boolean } = {},
): Promise<void> {
  if (options.deleted) track("account_deleted");
  else if (!options.forced) track("signed_out");
  forgetStudent();
  try {
    await removeStoredSession();
  } catch {
    // A token could not be removed from the phone. A password or Google
    // sign-in cannot be made over it (each removes the stored session first,
    // or stops), the next launch removes it before reading it, and the count
    // shows us if it ever happens.
    track("sign_out_incomplete");
  }
  useAuthStore.getState().setStatus("signedOut");
  // Google's sheet must ask the next student on this phone who they are.
  await forgetGoogleAccount();
}
