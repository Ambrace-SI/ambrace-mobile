/** Mirrors the backend's /api/v1/me contract (ambrace-backend/app/schemas/profile.py). */

import type { CurriculumSubject } from "@/lib/curriculum/types";

export const BOARDS = ["CBSE", "ICSE", "STATE_BOARD", "OTHER"] as const;
export type Board = (typeof BOARDS)[number];

export const BOARD_LABELS: Record<Board, string> = {
  CBSE: "CBSE",
  ICSE: "ICSE",
  STATE_BOARD: "State board",
  OTHER: "Other",
};

export const MIN_CLASS_LEVEL = 5;
export const MAX_CLASS_LEVEL = 12;
export const CLASS_LEVELS = Array.from(
  { length: MAX_CLASS_LEVEL - MIN_CLASS_LEVEL + 1 },
  (_, index) => MIN_CLASS_LEVEL + index,
);

/**
 * Who the person is, as onboarding asks it. A teacher is an "educator" and
 * sees the app's teaching side.
 */
export type AccountType = "student" | "teacher";
/** Which side of the app a person belongs on. */
export type Side = "student" | "educator";

export function isEducator(type: AccountType): boolean {
  return type !== "student";
}

export const sideOf = (type: AccountType): Side =>
  isEducator(type) ? "educator" : "student";

export const ACCOUNT_TYPES: readonly AccountType[] = ["student", "teacher"];

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  student: "Student",
  teacher: "Teacher",
};

/** The languages Ambrace talks in, as the backend's VivaLanguage names them. */
export type VivaLanguage = "en" | "hi" | "hinglish";

export const DEFAULT_LANGUAGE: VivaLanguage = "en";

/** Each language in its own words, so a student finds theirs at a glance. */
export const LANGUAGES: readonly {
  id: VivaLanguage;
  label: string;
  detail: string;
}[] = [
  { id: "en", label: "English", detail: "Questions and answers in English" },
  { id: "hi", label: "हिंदी", detail: "सवाल और जवाब हिंदी में" },
  { id: "hinglish", label: "Hinglish", detail: "Hindi and English, mixed" },
];

/** The entry for a saved language, or English if the id is not one we know. */
export function languageOf(id: VivaLanguage) {
  return LANGUAGES.find((language) => language.id === id) ?? LANGUAGES[0];
}

/** The consent wording on screen, as the backend's ConsentVersion names it. */
export const CONSENT_VERSION = "2026-12";

/** The box ticked by someone who already has a profile. */
export type Consent = {
  /** Whose sentence was on screen: students and teachers agree to different ones. */
  account_type: AccountType;
  consent_version: typeof CONSENT_VERSION;
};

/** Only null counts: a backend from before consent does not send the field. */
export function owesConsent(profile: Profile): boolean {
  return (
    profile.consent_at === null && ACCOUNT_TYPES.includes(profile.account_type)
  );
}

export type Profile = {
  name: string;
  /** E.164, e.g. "+919876543210". Null only on accounts from before it was required. */
  phone_number: string | null;
  account_type: AccountType;
  /** A student's class. Teachers have none: it is per group. */
  class_level: number | null;
  board: Board | null;
  school_name: string | null;
  school_address: string | null;
  /** The language Ambrace leads conversations in. */
  preferred_language: VivaLanguage;
  /** The subjects the student studies. Empty means "show every subject". */
  subject_ids?: string[];
  /** When the consent box was ticked. Null if never; absent on an older backend. */
  consent_at?: string | null;
  created_at: string;
  updated_at: string;
};

/**
 * What a person can set. A student needs a name and a class; a teacher only
 * a name. The type can be changed later, within the rules the
 * server enforces (see Settings → Profile).
 */
export type ProfileUpdate = {
  name: string;
  /** E.164. Every save carries one. */
  phone_number: string;
  account_type: AccountType;
  class_level?: number | null;
  board?: Board | null;
  school_name?: string | null;
  school_address?: string | null;
  /** Left out keeps the saved language. */
  preferred_language?: VivaLanguage;
  /** Left out keeps the saved subjects. */
  subject_ids?: string[];
  /** Sent by onboarding, once its box is ticked. Never changes a saved consent. */
  consent_version?: typeof CONSENT_VERSION;
};

/**
 * Details that can change on their own. Only these are sent, so a copy of the
 * profile that is older than the server's cannot undo anything else.
 */
export type ProfileChange =
  | { phone_number: string }
  | { preferred_language: VivaLanguage }
  | {
      subject_ids: string[];
      /** The class they were picked for: refused if it is another one by now. */
      expected_class_level: number;
    };

export type Me = {
  user_id: string;
  onboarding_complete: boolean;
  profile: Profile | null;
  /**
   * The subjects of a student's class, and the version of the catalog they
   * come from. Null for a teacher.
   */
  curriculum?: {
    catalog_version: string;
    subjects: CurriculumSubject[];
  } | null;
};
