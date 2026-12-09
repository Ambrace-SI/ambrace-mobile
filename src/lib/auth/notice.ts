import { create } from "zustand";

/**
 * Why the sign-in screen is showing, when it is not obvious: the account was
 * just deleted, the session ended before it could be, or Android closed the
 * app while the Google page was open so the sign-in could not finish. Kept in memory: it
 * only has to cross from the app's screens to sign-in, and a phone that was
 * restarted part-way learns it again from the server's next answer.
 */
export type SignInNotice =
  "account-deleted" | "session-ended" | "google-interrupted";

type NoticeState = {
  notice: SignInNotice | null;
  setNotice: (notice: SignInNotice | null) => void;
};

export const useSignInNotice = create<NoticeState>((set) => ({
  notice: null,
  setNotice: (notice) => set({ notice }),
}));
