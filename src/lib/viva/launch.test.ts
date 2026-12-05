import type { CurriculumSelection } from "@/lib/curriculum/types";
import { launchSelection, useVivaLaunch } from "@/lib/viva/launch";
import type { StudentAssignment } from "@/types/assignments";

const SELECTION: CurriculumSelection = {
  catalog_id: "ncert-cbse",
  catalog_version: "v1",
  class_level: 9,
  subject_id: "science",
  subject_name: "Science",
  chapters: [{ id: "motion", name: "Motion", topics: [] }],
};

const ASSIGNMENT: StudentAssignment = {
  assignment_id: "a1",
  group_id: "g1",
  group_name: "Group g1",
  owner_name: "Test Teacher",
  title: "Sound",
  subject_name: "Science",
  curriculum_selection: {
    ...SELECTION,
    chapters: [{ id: "sound", name: "Sound", topics: [] }],
  },
  due_on: null,
  created_at: "2026-11-25T10:00:00Z",
  status: "pending",
  session_id: null,
};

const launch = () => useVivaLaunch.getState();

beforeEach(() => useVivaLaunch.setState({ launch: null, lastError: null }));

describe("handing a choice from home to the viva screen", () => {
  test("there is nothing to start until the student chooses", () => {
    expect(launch().takeLaunch()).toBeNull();
  });

  test("a choice is taken exactly once, so reopening the screen cannot start a second viva", () => {
    launch().setLaunch({ kind: "practice", selection: SELECTION });

    expect(launch().takeLaunch()).toEqual({
      kind: "practice",
      selection: SELECTION,
    });
    expect(launch().takeLaunch()).toBeNull();
    expect(launch().launch).toBeNull();
  });

  test("a later choice replaces an earlier one that was never started", () => {
    launch().setLaunch({ kind: "practice", selection: SELECTION });
    launch().setLaunch({ kind: "assigned", assignment: ASSIGNMENT });

    expect(launch().takeLaunch()).toEqual({
      kind: "assigned",
      assignment: ASSIGNMENT,
    });
  });

  test("what the viva is about comes from the choice, or from the set viva", () => {
    expect(launchSelection({ kind: "practice", selection: SELECTION })).toBe(
      SELECTION,
    );
    expect(launchSelection({ kind: "assigned", assignment: ASSIGNMENT })).toBe(
      ASSIGNMENT.curriculum_selection,
    );
  });
});

describe("why the last viva stopped", () => {
  test("is kept for home to show, then cleared", () => {
    launch().setLastError("The microphone stopped.");
    expect(launch().lastError).toBe("The microphone stopped.");

    launch().setLastError(null);
    expect(launch().lastError).toBeNull();
  });

  test("taking the next choice does not lose it", () => {
    launch().setLastError("The microphone stopped.");
    launch().setLaunch({ kind: "practice", selection: SELECTION });

    launch().takeLaunch();

    expect(launch().lastError).toBe("The microphone stopped.");
  });
});
