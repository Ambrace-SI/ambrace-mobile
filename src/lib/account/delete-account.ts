import { fetchAuthSession } from "aws-amplify/auth";

import { httpStatus } from "@/lib/api/errors";
import { deleteMe } from "@/lib/api/me";
import { configureAuth } from "@/lib/auth/client";
import { useSignInNotice } from "@/lib/auth/notice";
import { leaveAmbrace } from "@/lib/auth/session";
import { useVivaLaunch } from "@/lib/viva/launch";

import {
  AccountDeletionFailed,
  type DeletionProblem,
} from "@/lib/account/deletion-problems";

export {
  AccountDeletionFailed,
  DELETION_PROBLEM_MESSAGES,
  type DeletionProblem,
} from "@/lib/account/deletion-problems";

/** How a deletion ended when it did not fail. Either way the phone signs out. */
export type DeletionOutcome = "deleted" | "session-ended";

let running: Promise<DeletionOutcome> | null = null;

/**
 * Deletes the account, then signs out, which shows the sign-in screen.
 *
 * Only one deletion runs at a time: a second press gets the first one's
 * promise. It does not belong to any screen, so leaving the screen or
 * sending the app to the background cannot stop the clean-up after the
 * server said yes.
 *
 * Nothing on the phone changes until the server has answered 204. A failure
 * throws `AccountDeletionFailed` and leaves the student signed in, so they
 * can retry; the server finishes a half-done deletion on retry.
 *
 * `resuming` is for an account the server already marks deleted
 * (`ACCOUNT_DELETED`): a deletion that started here or on another device and
 * may have stopped part-way. The server finishes it on any valid token, so the
 * token is used for that before it is thrown away. It is not counted again.
 */
export function deleteAccount({
  resuming = false,
}: { resuming?: boolean } = {}): Promise<DeletionOutcome> {
  // Forgotten once it ends, however it ends: signing out does not restart the
  // app, so the next person to sign in on this phone needs a fresh one.
  running ??= run(resuming).finally(() => {
    running = null;
  });
  return running;
}

async function run(resuming: boolean): Promise<DeletionOutcome> {
  try {
    await deleteWithFreshSession();
  } catch (error) {
    if (httpStatus(error) !== 401) {
      throw new AccountDeletionFailed(problemOf(httpStatus(error)));
    }
    // The session cannot be renewed: sign in again, then delete.
    useSignInNotice.getState().setNotice("session-ended");
    await leaveAmbrace({ forced: true });
    return "session-ended";
  }
  // Signing out clears the query cache and the keystore's tokens; what the
  // app holds in memory for the next viva is cleared here.
  useVivaLaunch.setState({ launch: null, lastError: null });
  useSignInNotice.getState().setNotice("account-deleted");
  await leaveAmbrace(resuming ? { forced: true } : { deleted: true });
  return "deleted";
}

/**
 * A refused session is renewed once and the request sent again.
 *
 * DELETE /me takes any valid token, even one whose account is marked deleted,
 * so a 401 here means the token itself was refused (expired or revoked), and
 * only a renewed one can go further.
 */
async function deleteWithFreshSession(): Promise<void> {
  try {
    await deleteMe();
  } catch (error) {
    if (httpStatus(error) !== 401 || !(await renewSession())) throw error;
    await deleteMe();
  }
}

async function renewSession(): Promise<boolean> {
  try {
    configureAuth();
    const session = await fetchAuthSession({ forceRefresh: true });
    return Boolean(session.tokens?.accessToken);
  } catch {
    return false;
  }
}

function problemOf(status: number | undefined): DeletionProblem {
  // No answer at all: offline, or the request timed out.
  if (status === undefined) return "offline";
  if (status === 429) return "too-many";
  return "server";
}
