import api from "@/lib/api/axios";
import type { StudentAssignment } from "@/types/assignments";
import type {
  InvitePreview,
  JoinedGroup,
  JoinGroupResult,
} from "@/types/groups";
import type { VivaLanguage } from "@/types/profile";
import type { VivaStartResponse } from "@/types/viva";

/**
 * The student's calls to /api/v1/groups. They reuse the configured API
 * instance, so the token and the sign-out handling are the same as for every
 * other call. The teacher's calls live in the web app only.
 */

export const GROUPS_PATH = "/api/v1/groups";

// ---------------------------------------------------------------- groups

export async function previewInvite(code: string): Promise<InvitePreview> {
  return (
    await api.get<InvitePreview>(
      `${GROUPS_PATH}/invite/${encodeURIComponent(code)}`,
    )
  ).data;
}

export async function joinGroup(code: string): Promise<JoinGroupResult> {
  return (await api.post<JoinGroupResult>(`${GROUPS_PATH}/join`, { code }))
    .data;
}

export async function listJoinedGroups(): Promise<JoinedGroup[]> {
  return (await api.get<JoinedGroup[]>(`${GROUPS_PATH}/joined`)).data;
}

export async function leaveGroup(groupId: string): Promise<void> {
  await api.delete(`${GROUPS_PATH}/joined/${encodeURIComponent(groupId)}`);
}

// ------------------------------------------------------------ set vivas

/** Every viva set for the signed-in student, across their groups. */
export async function listAssigned(): Promise<StudentAssignment[]> {
  return (await api.get<StudentAssignment[]>(`${GROUPS_PATH}/assigned`)).data;
}

/**
 * Starts a set viva. The server builds it from the assignment and answers
 * exactly as /viva/start does, so the voice engine takes it unchanged. The
 * student's own language goes with it: a teacher sets the chapter, not the
 * language a student answers in.
 */
export async function startAssignment(
  groupId: string,
  assignmentId: string,
  language: VivaLanguage,
): Promise<VivaStartResponse> {
  return (
    await api.post<VivaStartResponse>(
      `${GROUPS_PATH}/${encodeURIComponent(groupId)}/assignments/${encodeURIComponent(assignmentId)}/start`,
      { language },
    )
  ).data;
}
