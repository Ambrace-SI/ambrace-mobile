import { isGoogleSignInRunning } from "./google";
import { useSignInNotice } from "./notice";

/**
 * The address Cognito sends the student back to after Google carries the
 * result in its query: `code` and `state`, or `error`.
 */
export function isOAuthReturn(path: string): boolean {
  const query = path.split("?")[1] ?? "";
  const keys = new Set(
    query
      .split("&")
      .map((pair) => pair.split("=")[0])
      .filter(Boolean),
  );
  return keys.has("state") && (keys.has("code") || keys.has("error"));
}

/** The bare app address: what Cognito's sign-out page sends the app back to. */
const BARE_APP_ADDRESS = /^ambrace(-dev)?:\/\/\/?$/;

/**
 * Decides what the router does with a link that opened or reached the app.
 *
 * A Google return is not a screen. While a Google sign-in is waiting, it
 * reads the link itself, so the router leaves the screen alone. With nothing
 * waiting the code cannot be used any more, so the student lands on sign-in
 * with a note to tap Google again. That happens when Android closed the app
 * while the Google page was open (the link starts the app afresh), or when
 * the app came back to the front a moment before the link arrived and the
 * sign-in took that for the tab being closed.
 *
 * The bare app address, which ends a sign-out, is not a screen either.
 *
 * Any other link goes where it points. This must never throw: an error here
 * stops the app opening.
 */
export function routeIncomingLink({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}): string | null {
  try {
    if (!isOAuthReturn(path)) {
      return !initial && BARE_APP_ADDRESS.test(path) ? null : path;
    }
    if (!initial && isGoogleSignInRunning()) return null;
    useSignInNotice.getState().setNotice("google-interrupted");
    return "/";
  } catch {
    return "/";
  }
}
