import type { StudentAssignment } from "@/types/assignments";

const DUE = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
});

/** A due day (YYYY-MM-DD) read as the student's own calendar day. */
export function dueText(dueOn: string | null): string | null {
  if (!dueOn) return null;
  const [year, month, day] = dueOn.split("-").map(Number);
  return `Due ${DUE.format(new Date(year, month - 1, day))}`;
}

/** The small line under a set viva: its subject, who set it, and when it is due. */
export function assignedDetail(
  assignment: StudentAssignment,
  { showOwner = true }: { showOwner?: boolean } = {},
): string {
  return [
    assignment.subject_name,
    showOwner ? assignment.owner_name : null,
    assignment.status === "done" ? "Done" : dueText(assignment.due_on),
  ]
    .filter(Boolean)
    .join(" · ");
}
