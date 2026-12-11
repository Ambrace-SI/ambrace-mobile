/**
 * Who the events belong to.
 *
 * A student is a person in PostHog: their account ID, and beside it their
 * name, email, class, board and school, so a chart or a recording can be read
 * as "this student" without a second lookup. These live on the person only.
 * No event carries them (see `cleanProperties` in `posthog.ts`), so deleting
 * the person in PostHog removes them everywhere.
 */

import type { Me } from "@/types/profile";

import { withPostHog } from "./posthog";
import { forgetPersonalText, rememberPersonalText } from "./privacy";

/**
 * What PostHog keeps about a student. `name` and `email` are the property
 * names PostHog itself shows a person by. The email comes from the sign-in
 * account, not the profile; until it is known it is left out rather than sent
 * empty, so it never erases one already stored.
 *
 * The phone number is never sent: it is for reaching the person, not for
 * reading a chart. Fields are picked one by one; never spread the profile here.
 */
export function personProperties(me: Me, email: string | null) {
  const profile = me.profile;
  return {
    onboarding_complete: me.onboarding_complete,
    name: profile?.name.trim() || null,
    account_type: profile?.account_type ?? null,
    class_level: profile?.class_level ?? null,
    board: profile?.board ?? null,
    school_name: profile?.school_name ?? null,
    ...(email ? { email } : {}),
  };
}

/**
 * A note of what this launch last told PostHog about the student, so a
 * profile refetch that changed nothing does not send it all again. It is a
 * fingerprint, not the details, and it lives only in memory.
 */
let lastSentNote: string | null = null;

/**
 * A short, stable fingerprint of some text (FNV-1a). It only has to notice a
 * change; it guards nothing, so it does not need to be cryptographic.
 */
export function fingerprint(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function lastSent(): string | null {
  return lastSentNote;
}

function noteSent(sent: string | null): void {
  lastSentNote = sent;
}

/**
 * Ties this browser's events, including the ones from before sign-in, to the
 * student. Safe to call on every page load and every profile change: PostHog
 * is told only when it does not already know, that is on the first sign-in on
 * this browser and whenever a detail changes.
 *
 * The previous student is forgotten when their session ends, by sign-out or
 * by running out (see `watchAuthSession`), so two students on a shared phone
 * never share one identity.
 */
export function identifyStudent(me: Me, email: string | null): void {
  const properties = personProperties(me, email);
  // Kept on the phone only, so an error report can leave them out.
  rememberPersonalText({
    name: me.profile?.name,
    details: [
      me.profile?.school_name,
      me.profile?.school_address,
      me.profile?.phone_number,
      email,
    ],
  });
  const sending = fingerprint(JSON.stringify([me.user_id, properties]));

  withPostHog((client) => {
    const remembered = client.getDistinctId();
    // Both must agree: PostHog still knows this student, and what we would
    // say is what we said last. If PostHog's own memory was cleared, say it.
    if (remembered === me.user_id && lastSent() === sending) return;
    client.identify(me.user_id, properties);
    noteSent(sending);
  });
}

/**
 * Forgets the student on this device, so the next person to use the browser
 * does not inherit their identity.
 */
export function forgetStudent(): void {
  noteSent(null);
  forgetPersonalText();
  withPostHog((client) => client.reset());
}
