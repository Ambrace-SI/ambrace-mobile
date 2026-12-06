import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  joinGroup,
  leaveGroup,
  listAssigned,
  listJoinedGroups,
  previewInvite,
} from "@/lib/groups/api";
import type { StudentAssignment } from "@/types/assignments";

export const JOINED_GROUPS_KEY = ["groups", "joined"] as const;
/** The student's set vivas. Refreshed whenever a viva ends. */
export const ASSIGNED_KEY = ["groups", "assigned"] as const;

// ---------------------------------------------------------------- groups

export function useInvitePreview(code: string | null) {
  return useQuery({
    queryKey: ["groups", "invite", code],
    queryFn: () => previewInvite(code as string),
    enabled: Boolean(code),
    // A dead code stays dead; asking again only spends the rate limit.
    retry: false,
  });
}

export function useJoinedGroups() {
  return useQuery({ queryKey: JOINED_GROUPS_KEY, queryFn: listJoinedGroups });
}

export function useJoinGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => joinGroup(code),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: JOINED_GROUPS_KEY });
    },
  });
}

export function useLeaveGroup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (groupId: string) => leaveGroup(groupId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: JOINED_GROUPS_KEY });
    },
  });
}

// ------------------------------------------------------------ set vivas

export function useAssigned() {
  // A teacher may set one at any moment: checked again on every visit.
  return useQuery({
    queryKey: ASSIGNED_KEY,
    queryFn: listAssigned,
    staleTime: 0,
  });
}

const isPending = (assignments: StudentAssignment[]) =>
  assignments.filter((a) => a.status === "pending");

/** Vivas set for the student and not done yet: what is waiting. */
export function usePendingAssigned(): StudentAssignment[] {
  const { data } = useQuery({
    queryKey: ASSIGNED_KEY,
    queryFn: listAssigned,
    staleTime: 0,
    select: isPending,
  });
  return data ?? [];
}
