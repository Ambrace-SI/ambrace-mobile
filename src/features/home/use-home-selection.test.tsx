import { act, renderHook, waitFor } from "@testing-library/react-native";

import * as groupsApi from "@/lib/groups/api";
import { ASSIGNED_KEY } from "@/lib/groups/use-groups";
import { useRecentChapters } from "@/lib/viva/recent-chapters";
import { createQueryWrapper } from "@/test-helpers/query-wrapper";
import type { StudentAssignment } from "@/types/assignments";

import { useHomeSelection } from "./use-home-selection";

jest.mock("@/lib/curriculum/selectors", () =>
  jest
    .requireActual("@/test-helpers/curriculum-over-require")
    .selectorsOverRequire(),
);
jest.mock("@/lib/groups/api", () => ({ listAssigned: jest.fn() }));

const api = jest.mocked(groupsApi);

const setViva: StudentAssignment = {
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
    chapters: [{ id: "friction", name: "Friction", topics: [] }],
  },
  due_on: null,
  created_at: "2026-12-01T10:00:00Z",
  status: "pending",
  session_id: null,
};

async function ready(assigned: StudentAssignment[] = []) {
  api.listAssigned.mockResolvedValue(assigned);
  const { client, wrapper } = createQueryWrapper();
  const hook = await renderHook(() => useHomeSelection(8), { wrapper });
  await waitFor(() => expect(hook.result.current.setup.catalog).toBe("ready"));
  await waitFor(() =>
    expect(hook.result.current.pending).toHaveLength(assigned.length),
  );
  return { ...hook, client };
}

beforeEach(() => useRecentChapters.setState({ recent: [] }));
afterEach(() => jest.clearAllMocks());

describe("what Home is set to", () => {
  test("nothing can start until the student picks a subject and a chapter", async () => {
    const { result } = await ready();
    expect(result.current.launch).toBeNull();
    expect(result.current.choice.subject).toBeNull();

    const subject = result.current.setup.subjects[0];
    await act(() =>
      result.current.setup.select({ type: "subject", value: subject.id }),
    );
    expect(result.current.launch).toBeNull();

    const chapter = result.current.setup.chapters[0];
    await act(() =>
      result.current.setup.select({ type: "chapter", value: chapter.id }),
    );
    expect(result.current.choice).toEqual({
      subject: { id: subject.id, name: subject.name },
      chapter: { name: chapter.name },
      topics: [],
    });
    expect(result.current.launch).toMatchObject({
      kind: "practice",
      selection: { subject_id: subject.id },
    });
  });

  test("a teacher's viva takes over Home and starts as that viva", async () => {
    const { result } = await ready([setViva]);
    await act(() => result.current.loadTeacher("a1"));

    expect(result.current.teacher).toEqual(setViva);
    expect(result.current.choice.chapter).toEqual({ name: "Friction" });
    expect(result.current.launch).toEqual({
      kind: "assigned",
      assignment: setViva,
    });
  });

  test("putting the teacher's viva aside returns to the student's own choice", async () => {
    const { result } = await ready([setViva]);
    await act(() => result.current.loadTeacher("a1"));
    await act(() => result.current.clearTeacher());

    expect(result.current.teacher).toBeNull();
    expect(result.current.choice.subject).toBeNull();
    expect(result.current.launch).toBeNull();
  });

  test("a teacher's viva that is no longer waiting cannot be started", async () => {
    const { result, client } = await ready([setViva]);
    await act(() => result.current.loadTeacher("a1"));

    const done = [{ ...setViva, status: "done" as const }];
    api.listAssigned.mockResolvedValue(done);
    await act(() => client.setQueryData(ASSIGNED_KEY, done));
    await waitFor(() => expect(result.current.teacher).toBeNull());
    expect(result.current.launch).toBeNull();
  });

  test("the last subject used on this phone is chosen again", async () => {
    api.listAssigned.mockResolvedValue([]);
    const { wrapper } = createQueryWrapper();
    const first = await renderHook(() => useHomeSelection(8), { wrapper });
    await waitFor(() =>
      expect(first.result.current.setup.catalog).toBe("ready"),
    );
    const subject = first.result.current.setup.subjects[1];
    const chapter = subject.chapters[0];
    await first.unmount();

    useRecentChapters.setState({
      recent: [
        {
          usedAt: "2026-12-01T10:00:00Z",
          selection: {
            catalog_id: "ncert-cbse",
            catalog_version: "v1",
            class_level: 8,
            subject_id: subject.id,
            subject_name: subject.name,
            chapters: [{ id: chapter.id, name: chapter.name, topics: [] }],
          },
        },
      ],
    });
    // Reading storage must not wipe what the test put in the store.
    jest
      .spyOn(useRecentChapters.getState(), "load")
      .mockResolvedValue(undefined);

    const { result } = await renderHook(() => useHomeSelection(8), {
      wrapper,
    });
    await waitFor(() =>
      expect(result.current.choice.subject?.id).toBe(subject.id),
    );
    // Only the subject is remembered: the chapter is chosen fresh each time.
    expect(result.current.choice.chapter).toBeNull();
  });
});
