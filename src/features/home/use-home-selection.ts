import { useState } from "react";

import { usePendingAssigned } from "@/lib/groups/use-groups";
import { useVivaSetup } from "@/lib/hooks/use-viva-setup";
import type { VivaLaunch } from "@/lib/viva/launch";
import type { Me } from "@/types/profile";

import { choiceOf, type HomeChoice } from "./home-view";

/**
 * What Home is set to: the student's own subject, chapter and topics, or a
 * viva their teacher set. Picking one's own always puts the teacher's aside.
 * Nothing is chosen to begin with.
 */
export function useHomeSelection(
  classLevel: number,
  known: Me["curriculum"],
  subjectIds?: readonly string[],
) {
  const setup = useVivaSetup(classLevel, known, subjectIds);
  const pending = usePendingAssigned();
  const [teacherId, setTeacherId] = useState<string | null>(null);
  // Only a viva that is still waiting can be loaded: one finished elsewhere
  // drops out of the list, and Home returns to the student's own choice.
  const teacher =
    pending.find((assignment) => assignment.assignment_id === teacherId) ??
    null;

  const chosen = setup.chosen;
  const own: HomeChoice = {
    subject: setup.subject
      ? { id: setup.subject.id, name: setup.subject.name }
      : null,
    chapter: setup.chapter ? { name: setup.chapter.name } : null,
    topics:
      setup.chapter && chosen
        ? [
            ...setup.chapter.topics
              .filter((topic) => chosen.topicIds.includes(topic.id))
              .map((topic) => topic.name),
            ...chosen.customTopics,
          ]
        : [],
  };

  const launch: VivaLaunch | null = teacher
    ? { kind: "assigned", assignment: teacher }
    : setup.resolved
      ? { kind: "practice", selection: setup.resolved }
      : null;

  return {
    setup,
    pending,
    teacher,
    choice: teacher ? choiceOf(teacher.curriculum_selection) : own,
    /** What the Start key hands to the viva screen, or null until ready. */
    launch,
    loadTeacher: (assignmentId: string) => setTeacherId(assignmentId),
    clearTeacher: () => setTeacherId(null),
    /** Back to nothing chosen: no teacher's viva, no subject. */
    reset: () => {
      setTeacherId(null);
      setup.select({ type: "subject", value: "" });
    },
  };
}

export type HomeSelection = ReturnType<typeof useHomeSelection>;
