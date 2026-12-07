/** Mirrors the student's side of the backend's set-viva contract (ambrace-backend/app/schemas/assignment.py). */

import type { CurriculumSelection } from "@/lib/curriculum/types";

/** A viva set for the signed-in student, in one of their groups. */
export type StudentAssignment = {
  assignment_id: string;
  group_id: string;
  group_name: string;
  owner_name: string;
  title: string;
  subject_name: string;
  curriculum_selection: CurriculumSelection;
  due_on: string | null;
  created_at: string;
  status: "pending" | "done";
  /** Once done: the session whose report they can open. */
  session_id: string | null;
};
