import { subjectIcon } from "@/lib/curriculum/subject-icon";
import type { StudentAssignment } from "@/types/assignments";

import {
  assignedMeta,
  choiceOf,
  firstNameOf,
  homeView,
  teacherChipText,
  topicsText,
} from "./home-view";

const science = { id: "science", name: "Science" };
const friction = { name: "Friction" };

const states = (view: ReturnType<typeof homeView>) =>
  view.keys.map((key) => key.state);

describe("homeView", () => {
  it("asks for a subject first and locks the rest", () => {
    const view = homeView({ subject: null, chapter: null, topics: [] });
    expect(view.ready).toBe(false);
    expect(view.title).toBe("Choose a subject and chapter");
    expect(view.detail).toBe("");
    expect(states(view)).toEqual(["next", "locked", "locked"]);
    expect(view.keys.map((key) => key.value)).toEqual([
      "Choose",
      "After subject",
      "After chapter",
    ]);
    expect(view.startLabel).toBe("Start, opens the subjects first");
  });

  it("points at the chapter once a subject is set", () => {
    const view = homeView({ subject: science, chapter: null, topics: [] });
    expect(view.ready).toBe(false);
    expect(view.title).toBe("Now choose a chapter");
    expect(view.detail).toBe("Science");
    expect(states(view)).toEqual(["chosen", "next", "locked"]);
    expect(view.startLabel).toBe("Start, opens the chapters first");
  });

  it("is ready with a chapter, and the topic starts as the entire chapter", () => {
    const view = homeView({ subject: science, chapter: friction, topics: [] });
    expect(view.ready).toBe(true);
    expect(view.title).toBe("Friction");
    expect(view.detail).toBe("Science · Entire chapter");
    expect(states(view)).toEqual(["chosen", "chosen", "chosen"]);
    expect(view.keys[2].value).toBe("Entire chapter");
    expect(view.startLabel).toBe("Start viva");
  });
});

describe("topicsText", () => {
  it("names one topic and counts several", () => {
    expect(topicsText([])).toBe("Entire chapter");
    expect(topicsText(["Fluid friction"])).toBe("Fluid friction");
    expect(topicsText(["A", "B", "C"])).toBe("3 topics");
  });
});

const assignment = (due_on: string | null): StudentAssignment => ({
  assignment_id: "a1",
  group_id: "g1",
  group_name: "8A Science",
  owner_name: "Test Teacher",
  title: "Friction",
  subject_name: "Science",
  curriculum_selection: {
    catalog_id: "ncert-cbse",
    catalog_version: "v1",
    class_level: 8,
    subject_id: "science",
    subject_name: "Science",
    chapters: [
      {
        id: "friction",
        name: "Friction",
        topics: [{ id: "t1", name: "Fluid friction" }],
      },
    ],
  },
  due_on,
  created_at: "2026-12-01T10:00:00Z",
  status: "pending",
  session_id: null,
});

describe("a viva set by a teacher", () => {
  it("is one short line on Home, with the day it is due", () => {
    // 11 December 2026 is a Friday.
    expect(teacherChipText(assignment("2026-12-11"))).toBe(
      "Friction, from 8A Science · Fri",
    );
    expect(teacherChipText(assignment(null))).toBe("Friction, from 8A Science");
  });

  it("says its group and due date in the menu", () => {
    expect(assignedMeta(assignment("2026-12-11"))).toMatch(
      /^8A Science · due Fri,? 11 Dec$/,
    );
    expect(assignedMeta(assignment(null))).toBe("8A Science");
  });

  it("fills Home with its subject, chapter and topics", () => {
    const view = homeView(choiceOf(assignment(null).curriculum_selection));
    expect(view.ready).toBe(true);
    expect(view.detail).toBe("Science · Fluid friction");
  });
});

describe("firstNameOf", () => {
  it("greets by the first name, capitalised", () => {
    expect(firstNameOf("  kaushal test ")).toBe("Kaushal");
    expect(firstNameOf("")).toBe("");
  });
});

describe("subjectIcon", () => {
  it("gives each family of subjects its icon and the rest a neutral one", () => {
    expect(subjectIcon("science")).toBe("science");
    expect(subjectIcon("physics")).toBe("science");
    expect(subjectIcon("applied-mathematics")).toBe("calculate");
    // "social-science" is social science, not science.
    expect(subjectIcon("social-science")).toBe("public");
    expect(subjectIcon("hindi-course-a")).toBe("menu_book");
    expect(subjectIcon("fine-arts")).toBe("category");
    expect(subjectIcon(null)).toBe("category");
  });
});
