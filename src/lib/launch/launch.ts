import { create } from "zustand";

/**
 * The launch screen plays while the app loads. If loading ends early, the
 * launch is kept only this long for its own sake, so a returning student is
 * never made to watch an animation.
 */
export const MAX_HOLD_MS = 600;

/** How long the launch screen should still stay, once the app is ready. */
export function leaveDelay(shownAt: number, now: number): number {
  return Math.max(0, shownAt + MAX_HOLD_MS - now);
}

/**
 * The app is ready to be seen when fonts and the stored session are read
 * and, for a signed-in person, the profile request has answered or failed.
 */
export function isLaunchReady(input: {
  fontsSettled: boolean;
  session: "checking" | "signedIn" | "signedOut";
  profileSettled: boolean;
}): boolean {
  if (!input.fontsSettled || input.session === "checking") return false;
  return input.session === "signedOut" || input.profileSettled;
}

type LaunchState = {
  /** The profile request has answered or failed. Reported by the app layout. */
  profileSettled: boolean;
  /** The launch screen has gone. True for the rest of this run of the app. */
  done: boolean;
  settleProfile: () => void;
  finish: () => void;
};

export const useLaunch = create<LaunchState>((set) => ({
  profileSettled: false,
  done: false,
  settleProfile: () => set({ profileSettled: true }),
  finish: () => set({ done: true }),
}));
