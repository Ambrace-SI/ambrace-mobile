import { act, renderHook, waitFor } from "@testing-library/react-native";

import * as curriculumApi from "@/lib/api/curriculum";
import { ME_KEY } from "@/lib/hooks/use-me";
import { useVivaSetup } from "@/lib/hooks/use-viva-setup";
import {
  chaptersOf,
  TEST_CLASS,
  TEST_CURRICULUM,
} from "@/test-helpers/catalog";
import { createQueryWrapper } from "@/test-helpers/query-wrapper";

jest.mock("@/lib/api/curriculum", () =>
  jest.requireActual("@/test-helpers/catalog").curriculumApi(),
);

const api = jest.mocked(curriculumApi);

async function setup(subjectIds?: string[], known = TEST_CURRICULUM) {
  const { client, wrapper } = createQueryWrapper();
  const hook = await renderHook(
    () => useVivaSetup(TEST_CLASS, known, subjectIds),
    { wrapper },
  );
  return { ...hook, client };
}

afterEach(() => jest.clearAllMocks());

describe("choosing what a viva is about", () => {
  test("the subjects come with the profile, at no request", async () => {
    const { result } = await setup();

    expect(result.current.catalog).toBe("ready");
    expect(result.current.selection.classLevel).toBe(TEST_CLASS);
    expect(result.current.subjects).toEqual(TEST_CURRICULUM.subjects);
    expect(api.getChapters).not.toHaveBeenCalled();
  });

  test("the student's own subjects narrow the list; a stale list offers everything", async () => {
    const mine = await setup(["mathematics"]);
    expect(mine.result.current.subjects.map((s) => s.id)).toEqual([
      "mathematics",
    ]);

    const stale = await setup(["a-subject-of-another-class"]);
    expect(stale.result.current.subjects).toEqual(TEST_CURRICULUM.subjects);
  });

  test("a subject's chapters are fetched when it is opened, for the profile's catalog version", async () => {
    const { result } = await setup();
    expect(result.current.resolved).toBeNull();

    await act(() =>
      result.current.select({ type: "subject", value: "science" }),
    );
    expect(result.current.chaptersLoading).toBe(true);
    await waitFor(() =>
      expect(result.current.chapters).toEqual(chaptersOf("science")),
    );
    expect(api.getChapters).toHaveBeenCalledWith(
      TEST_CURRICULUM.catalog_version,
      TEST_CLASS,
      "science",
    );
    expect(result.current.chaptersLoading).toBe(false);
    expect(result.current.resolved).toBeNull();

    const chapter = result.current.chapters[0];
    await act(() =>
      result.current.select({ type: "chapter", value: chapter.id }),
    );

    expect(result.current.chapter?.id).toBe(chapter.id);
    expect(result.current.chosen).toEqual({
      chapterId: chapter.id,
      topicIds: [],
      customTopics: [],
    });
    expect(result.current.resolved).toMatchObject({
      class_level: TEST_CLASS,
      subject_id: "science",
      chapters: [{ id: chapter.id, name: chapter.name }],
    });
  });

  test("changing the subject discards the chapter chosen under the old one", async () => {
    const { result } = await setup();
    await act(() =>
      result.current.select({ type: "subject", value: "science" }),
    );
    await waitFor(() => expect(result.current.chapters).not.toHaveLength(0));
    await act(() =>
      result.current.select({
        type: "chapter",
        value: result.current.chapters[0].id,
      }),
    );
    expect(result.current.resolved).not.toBeNull();

    await act(() =>
      result.current.select({ type: "subject", value: "mathematics" }),
    );

    expect(result.current.chosen).toBeUndefined();
    expect(result.current.resolved).toBeNull();
  });
});

describe("when the catalog does not arrive", () => {
  test("chapters that fail to load can be tried again", async () => {
    api.getChapters.mockRejectedValueOnce(new Error("offline"));
    const { result } = await setup();
    await act(() =>
      result.current.select({ type: "subject", value: "science" }),
    );
    await waitFor(() => expect(result.current.chaptersFailed).toBe(true));

    await act(() => result.current.retryCatalog());

    await waitFor(() =>
      expect(result.current.chapters).toEqual(chaptersOf("science")),
    );
    expect(result.current.chaptersFailed).toBe(false);
  });

  test("a profile without subjects shows as failed, and trying again asks for the profile", async () => {
    const { result, client } = await setup(undefined, null as never);
    const invalidate = jest.spyOn(client, "invalidateQueries");

    expect(result.current.catalog).toBe("failed");
    expect(result.current.subjects).toEqual([]);

    await act(() => result.current.retryCatalog());
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ME_KEY });
  });
});
