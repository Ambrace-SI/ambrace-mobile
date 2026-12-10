import { create } from "zustand";

/** Which way of signing in or signing up is running, if any. */
export type AuthAction = "password" | "google";

/**
 * One sign-in or sign-up at a time, across both screens and both methods.
 *
 * The sign-in library keeps a single sign-in in progress, so a password
 * sign-in started while Google's sheet is open would cut across it. A button
 * can be disabled, but the keyboard's "Go" key and a second screen cannot,
 * so the rule lives here and the screens only draw it.
 */
export const useAuthAction = create<{ running: AuthAction | null }>(() => ({
  running: null,
}));

/**
 * Runs `work` unless a sign-in is already running, in which case it does
 * nothing. Whatever happens, nothing is left marked as running afterwards.
 */
export async function runAuthAction(
  action: AuthAction,
  work: () => Promise<void>,
): Promise<void> {
  if (useAuthAction.getState().running) return;
  useAuthAction.setState({ running: action });
  try {
    await work();
  } finally {
    useAuthAction.setState({ running: null });
  }
}
