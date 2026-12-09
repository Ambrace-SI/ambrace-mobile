/**
 * Why a deletion did not happen, and what to say. Kept apart from the
 * deletion itself, which needs the sign-in library, so screens and tests can
 * use them on their own.
 */

/** Why a deletion did not happen. The student is still signed in. */
export type DeletionProblem = "offline" | "too-many" | "server";

/** What to tell the student for each problem. Shared by the screen and the gate. */
export const DELETION_PROBLEM_MESSAGES: Record<DeletionProblem, string> = {
  offline: "Couldn't reach Ambrace. Check your connection and try again.",
  "too-many": "Too many tries. Wait a minute, then try again.",
  server: "Your account couldn't be deleted just now. Please try again.",
};

export class AccountDeletionFailed extends Error {
  constructor(readonly problem: DeletionProblem) {
    super(`Account deletion failed: ${problem}`);
    this.name = "AccountDeletionFailed";
  }
}
