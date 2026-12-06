/** Mirrors the student's side of the backend's /api/v1/groups contract (ambrace-backend/app/schemas/group.py). */

/** What a student sees before joining. Never the roster. */
export type InvitePreview = {
  group_name: string;
  owner_name: string;
  class_level: number | null;
  /** The student is in this group already; the page says so instead of "Join". */
  already_member: boolean;
};

/** A group as one of its students sees it. No roster and no code. */
export type JoinedGroup = {
  group_id: string;
  name: string;
  owner_name: string;
  class_level: number | null;
  joined_at: string;
};

/** The group just joined; already_member is true when nothing changed. */
export type JoinGroupResult = JoinedGroup & { already_member: boolean };
