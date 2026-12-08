import type { IconName } from "@/components/ui/icon-paths";
import { subjectIcon } from "@/lib/curriculum/subject-icon";
import type { CurriculumSelection } from "@/lib/curriculum/types";
import type { StudentAssignment } from "@/types/assignments";

export type Step = "subject" | "chapter" | "topic";
export const STEPS: readonly Step[] = ["subject", "chapter", "topic"];

export const STEP_LABELS: Record<Step, string> = {
  subject: "Subject",
  chapter: "Chapter",
  topic: "Topic",
};

export const STEP_TITLES: Record<Step, string> = {
  subject: "Pick a subject",
  chapter: "Pick a chapter",
  topic: "What should it cover?",
};

export const ENTIRE_CHAPTER_LABEL = "Entire chapter";

/** What Home knows about the choice so far. Names only: it draws, it does not decide. */
export type HomeChoice = {
  subject: { id: string; name: string } | null;
  chapter: { name: string } | null;
  /** Names of the topics picked; empty means the entire chapter. */
  topics: readonly string[];
};

export type DockKey = {
  step: Step;
  label: string;
  icon: IconName;
  value: string;
  /** chosen: filled in. next: the one to press now. locked: not yet. */
  state: "chosen" | "next" | "locked";
};

export type HomeView = {
  /** A chapter is chosen, so a viva can start. */
  ready: boolean;
  title: string;
  detail: string;
  keys: DockKey[];
  /** What a screen reader says for the Start key. */
  startLabel: string;
};

export function topicsText(topics: readonly string[]): string {
  if (topics.length === 0) return ENTIRE_CHAPTER_LABEL;
  if (topics.length === 1) return topics[0];
  return `${topics.length} topics`;
}

/** The same choice, read from a finished selection (a teacher's viva). */
export function choiceOf(selection: CurriculumSelection): HomeChoice {
  const chapter = selection.chapters[0];
  return {
    subject: { id: selection.subject_id, name: selection.subject_name },
    chapter: chapter ? { name: chapter.name } : null,
    topics: chapter ? chapter.topics.map((topic) => topic.name) : [],
  };
}

/**
 * Everything Home writes on the screen for a choice: the words under the
 * dial, the three dock keys, and the name of the Start key.
 */
export function homeView({ subject, chapter, topics }: HomeChoice): HomeView {
  const ready = Boolean(subject && chapter);
  const topic = topicsText(topics);

  const keys: DockKey[] = [
    {
      step: "subject",
      label: STEP_LABELS.subject,
      icon: subjectIcon(subject?.id),
      value: subject ? subject.name : "Choose",
      state: subject ? "chosen" : "next",
    },
    {
      step: "chapter",
      label: STEP_LABELS.chapter,
      icon: "auto_stories",
      value: chapter ? chapter.name : subject ? "Choose" : "After subject",
      state: chapter ? "chosen" : subject ? "next" : "locked",
    },
    {
      step: "topic",
      label: STEP_LABELS.topic,
      icon: "adjust",
      value: ready ? topic : "After chapter",
      state: ready ? "chosen" : "locked",
    },
  ];

  if (subject && chapter) {
    return {
      ready,
      title: chapter.name,
      detail: `${subject.name} · ${topic}`,
      keys,
      startLabel: "Start viva",
    };
  }
  return {
    ready,
    title: subject ? "Now pick a chapter" : "What do you want to talk through?",
    detail: subject
      ? `${subject.name} is set. Choose a chapter from the keys below.`
      : "Choose a subject and a chapter with the keys below. Topic is optional.",
    keys,
    startLabel: subject
      ? "Start, pick a chapter first"
      : "Start, pick a subject first",
  };
}

const WEEKDAY = new Intl.DateTimeFormat("en-IN", { weekday: "short" });
const DAY = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
});

/** A due day (YYYY-MM-DD) as the student's own calendar day. */
function dueDate(dueOn: string): Date {
  const [year, month, day] = dueOn.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/** "Friction, from 8A Science · Fri": a set viva in one short line. */
export function teacherChipText(assignment: StudentAssignment): string {
  const from = `${assignment.title}, from ${assignment.group_name}`;
  return assignment.due_on
    ? `${from} · ${WEEKDAY.format(dueDate(assignment.due_on))}`
    : from;
}

/** "8A Science · due Fri, 11 Dec": the second line of a set viva in the menu. */
export function assignedMeta(assignment: StudentAssignment): string {
  return assignment.due_on
    ? `${assignment.group_name} · due ${DAY.format(dueDate(assignment.due_on))}`
    : assignment.group_name;
}

/** "kaushal test" greets as "Kaushal": a name typed in a hurry still reads as a name. */
export function firstNameOf(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? "";
  return first.charAt(0).toLocaleUpperCase() + first.slice(1);
}
