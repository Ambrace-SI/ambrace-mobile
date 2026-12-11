/**
 * What must never leave the browser, and how it is kept there.
 *
 * Two rules, both applied before anything is sent:
 * 1. A part of the screen that shows what a student said, or who they are, is
 *    marked with `PRIVATE_CLASS`. Recordings draw a blank block in its place,
 *    and a click on it is not captured.
 * 2. Credentials are removed from every event (`scrubSecrets`).
 *
 * This file knows nothing about how analytics is sent, so a screen can mark
 * its content without depending on the analytics vendor's code.
 */

/**
 * Put this class on any element that shows what a student said, or who they
 * are: the captions, the examiner's notes, a name, an email, a school.
 *
 * The name is PostHog's own, not ours to choose: its screen recorder blocks
 * elements with this class, and its click capture ignores them and everything
 * inside them. An attribute of our own would only be honoured by one of the
 * two. Put it on the outermost element that carries the content, including a
 * button whose label names the student: attributes are captured too.
 *
 * Typed input needs no mark; every input is masked.
 */
export const PRIVATE_CLASS = "ph-no-capture";

const SECRET_PATTERNS: readonly [RegExp, string][] = [
  // Sign-in codes and tokens carried in an address.
  [
    /([?&#](?:code|state|access_token|id_token|refresh_token|token|key)=)[^&#\s"']*/gi,
    "$1[REDACTED]",
  ],
  // Gemini's short-lived session tokens and API keys.
  [/auth_tokens\/[a-zA-Z0-9_\-.]+/gi, "[REDACTED_TOKEN]"],
  [/AIza[a-zA-Z0-9_\-]+/g, "[REDACTED_KEY]"],
];

/** How deep an event is searched. Events are shallow; this only stops a loop. */
const MAX_DEPTH = 8;

function isPlainObject(value: object): boolean {
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Removes credentials from every piece of text in a value, however nested. */
export function scrubSecrets<T>(value: T, depth = 0): T {
  if (typeof value === "string") {
    let text: string = value;
    for (const [pattern, replacement] of SECRET_PATTERNS)
      text = text.replace(pattern, replacement);
    return text as T;
  }
  if (value === null || typeof value !== "object" || depth > MAX_DEPTH)
    return value;
  if (Array.isArray(value))
    return value.map((item) => scrubSecrets(item, depth + 1)) as T;
  // Only plain objects are rebuilt. Anything else (an event's timestamp is a
  // Date) would lose what makes it what it is, and holds no text to scrub.
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      scrubSecrets(item, depth + 1),
    ]),
  ) as T;
}

/** An address without its query: enough to see what was called, and no more. */
export function withoutQuery(address: string): string {
  const cut = address.search(/[?#]/);
  return cut === -1 ? address : address.slice(0, cut);
}

/*
 * Error reports (AMBRACE-115). An error's message is written by whatever
 * failed, so it can repeat anything the app was holding: an email in a
 * validation error, a name in an address, a line of a conversation. What may
 * leave the phone in an error report is its kind, its stack and a message with
 * these removed:
 *
 * 1. Anything past 500 characters, cut first: longer text is more likely a
 *    pasted conversation than a message, and it keeps the patterns below fast.
 * 2. Anything shaped like an email or a phone number.
 * 3. The query of any address (where a name or a code travels).
 * 4. The signed-in student's own name (whole and each part), school, address
 *    and phone, remembered at sign-in (`identifyStudent`) and forgotten at
 *    sign-out.
 *
 * Only the error's own text is rewritten. Stack frames come from the app's
 * code, and PostHog's own properties ($session_id, $app_namespace, ...) are
 * what link and sort a report; changing them would break both.
 */

const MAX_ERROR_TEXT = 500;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/gi;
// A run of digits with the usual separators (not dots: those are versions
// and addresses). Which runs are phone numbers is decided in `phoneOrNot`.
const PHONE_LIKE = /\+?\(?\d[\d\s()-]{7,}\d/g;
const DATE_START = /^\d{4}-\d{2}-\d{2}/;
const ADDRESS = /\b(?:https?|wss?):\/\/[^\s"'<>]+/gi;
// Letters of the scripts a student's name is likely written in, so "Ren"
// is removed as a word but not from inside "render".
const LETTER = /[A-Za-zÀ-ɏऀ-ॿ]/;

let personalText: string[] = [];

/** The signed-in student's own details, to remove from any error text. */
export function rememberPersonalText({
  name,
  details = [],
}: {
  name?: string | null;
  /** Removed only whole: the words of a school's name are ordinary words. */
  details?: readonly (string | null | undefined)[];
}): void {
  const words = new Set<string>();
  for (const value of [name, ...details]) {
    const text = value?.trim();
    if (text && text.length >= 3) words.add(text);
  }
  // Each part of the name on its own too: an error may use only one.
  for (const part of name?.trim().split(/\s+/) ?? [])
    if (part.length >= 3) words.add(part);
  // Longest first, so "Riya Sharma" goes as one before "Riya" is looked for.
  personalText = [...words].sort((a, b) => b.length - a.length);
}

export function forgetPersonalText(): void {
  personalText = [];
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function removeWord(text: string, word: string): string {
  return text.replace(
    new RegExp(escapeRegExp(word), "gi"),
    (found: string, at: number, whole: string) =>
      LETTER.test(whole[at - 1] ?? "") ||
      LETTER.test(whole[at + found.length] ?? "")
        ? found
        : "[PERSONAL]",
  );
}

/**
 * Whether a run of digits is a phone number. With separators or a +, 10 to 15
 * digits are. Without, only 10 (or 12 starting 91), so a 13-digit timestamp
 * or a 20-digit session id stays. A run that starts with a date keeps the
 * date and is looked at again after it ("2026-12-11 10:57" stays).
 */
function phoneOrNot(run: string): string {
  const date = DATE_START.exec(run);
  if (date) return date[0] + scrubPhones(run.slice(date[0].length));
  const digits = run.replace(/\D/g, "");
  const plain = /^\d+$/.test(run);
  const phone = plain
    ? digits.length === 10 || (digits.length === 12 && digits.startsWith("91"))
    : digits.length >= 10 && digits.length <= 15;
  return phone ? "[PHONE]" : run;
}

function scrubPhones(text: string): string {
  return text.replace(PHONE_LIKE, phoneOrNot);
}

/** Error text with emails, phone numbers, address queries and the student's details removed. */
export function scrubPersonalText(text: string): string {
  let scrubbed = scrubPhones(
    text
      .slice(0, MAX_ERROR_TEXT)
      .replace(ADDRESS, (address) => withoutQuery(address))
      .replace(EMAIL, "[EMAIL]"),
  );
  for (const word of personalText) scrubbed = removeWord(scrubbed, word);
  return scrubbed;
}

type Properties = Record<string, unknown>;

function scrubText(value: unknown): unknown {
  return typeof value === "string" ? scrubPersonalText(value) : value;
}

/** `scrub` on each plain object of a list; anything else as it was. */
function eachEntry(list: unknown, scrub: (entry: Properties) => Properties) {
  return Array.isArray(list)
    ? list.map((entry: unknown) =>
        entry !== null && typeof entry === "object" && isPlainObject(entry)
          ? scrub(entry as Properties)
          : entry,
      )
    : list;
}

type CapturedEvent = { event?: string; properties?: unknown };

/**
 * An error report (`$exception`) with personal details removed from its own
 * text: each exception's message, the message fields PostHog may add, and the
 * steps recorded before it. Any other event, and every other property, as it was.
 */
export function scrubErrorEvent<T extends CapturedEvent>(event: T): T {
  const properties = event.properties;
  if (
    event.event !== "$exception" ||
    properties === null ||
    typeof properties !== "object" ||
    !isPlainObject(properties)
  )
    return event;
  const own = properties as Properties;
  const scrubbed: Properties = { ...own };
  if ("$exception_list" in own)
    scrubbed.$exception_list = eachEntry(own.$exception_list, (entry) => ({
      ...entry,
      value: scrubText(entry.value),
    }));
  if ("$exception_message" in own)
    scrubbed.$exception_message = scrubText(own.$exception_message);
  if (Array.isArray(own.$exception_values))
    scrubbed.$exception_values = own.$exception_values.map(scrubText);
  if ("$exception_steps" in own)
    scrubbed.$exception_steps = eachEntry(own.$exception_steps, (step) => ({
      ...step,
      $message: scrubText(step.$message),
    }));
  return { ...event, properties: scrubbed };
}
