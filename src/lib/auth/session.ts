import { signOut } from "aws-amplify/auth";
import { Hub } from "aws-amplify/utils";
import { create } from "zustand";

import { forgetStudent } from "@/lib/analytics/identity";
import { track } from "@/lib/analytics/events";

import { configureAuth, getAccessToken } from "./client";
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
    configureAuth();
    await signOut();
  } catch {
    // The stored tokens are removed before the network call; nothing to undo.
  }
  useAuthStore.getState().setStatus("signedOut");
  // Google's sheet must ask the next student on this phone who they are.
  await forgetGoogleAccount();
}
