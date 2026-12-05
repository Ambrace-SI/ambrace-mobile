import { act, renderHook, waitFor } from "@testing-library/react-native";

import { curriculum } from "@/lib/curriculum/selectors";
import { useVivaSetup } from "@/lib/hooks/use-viva-setup";

jest.mock("@/lib/curriculum/selectors", () =>
  jest
    .requireActual("@/test-helpers/curriculum-over-require")
    .selectorsOverRequire(),
);

async function ready(classLevel: number) {
  const hook = await renderHook(() => useVivaSetup(classLevel));
  await waitFor(() => expect(hook.result.current.catalog).toBe("ready"));
  return hook;
}

afterEach(() => jest.restoreAllMocks());

describe("choosing what a viva is about", () => {
  test("the class comes from the profile and decides which subjects exist", async () => {
    const { result } = await ready(7);

    expect(result.current.selection.classLevel).toBe(7);
    expect(result.current.subjects.length).toBeGreaterThan(0);
    expect(result.current.subjects.map((subject) => subject.id)).toEqual(
      curriculum.getSubjects(7).map((subject) => subject.id),
    );
    // Every subject offered can actually be examined.
    expect(
      result.current.subjects.every((subject) => subject.chapters.length > 0),
    ).toBe(true);
  });

  test("nothing is resolved until a subject and a chapter are picked", async () => {
    const { result } = await ready(7);
    expect(result.current.resolved).toBeNull();
    expect(result.current.chapters).toEqual([]);

    const subject = result.current.subjects[0];
    await act(() =>
      result.current.select({ type: "subject", value: subject.id }),
    );

    expect(result.current.subject?.id).toBe(subject.id);
    expect(result.current.chapters.length).toBeGreaterThan(0);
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
      class_level: 7,
      subject_id: subject.id,
      chapters: [{ id: chapter.id, name: chapter.name }],
    });
  });

  test("changing the subject discards the chapter chosen under the old one", async () => {
    const { result } = await ready(7);
    const [first, second] = result.current.subjects;
    await act(() =>
      result.current.select({ type: "subject", value: first.id }),
    );
    await act(() =>
      result.current.select({
        type: "chapter",
        value: result.current.chapters[0].id,
      }),
    );
    expect(result.current.resolved).not.toBeNull();

    await act(() =>
      result.current.select({ type: "subject", value: second.id }),
    );

    expect(result.current.chosen).toBeUndefined();
    expect(result.current.resolved).toBeNull();
  });
});

describe("loading the class's catalog", () => {
  test("shows as loading until it arrives", async () => {
    let arrive: () => void = () => undefined;
    jest.spyOn(curriculum, "loadClass").mockReturnValue(
      new Promise((resolve) => {
        arrive = resolve;
      }),
    );

    const { result } = await renderHook(() => useVivaSetup(8));
    expect(result.current.catalog).toBe("loading");
    expect(result.current.resolved).toBeNull();

    await act(async () => arrive());

    expect(result.current.catalog).toBe("ready");
  });

  test("a failed download can be tried again", async () => {
    const load = jest
      .spyOn(curriculum, "loadClass")
      .mockRejectedValueOnce(new Error("offline"));
    const { result } = await renderHook(() => useVivaSetup(9));
    await waitFor(() => expect(result.current.catalog).toBe("failed"));

    await act(() => result.current.retryCatalog());

    await waitFor(() => expect(result.current.catalog).toBe("ready"));
    expect(load).toHaveBeenCalledTimes(2);
    expect(load).toHaveBeenLastCalledWith(9);
  });

  test("an answer from an earlier attempt says nothing about the retry", async () => {
    const attempts: { fail: () => void; arrive: () => void }[] = [];
    jest.spyOn(curriculum, "loadClass").mockImplementation(
      () =>
        new Promise<void>((resolve, reject) => {
          attempts.push({
            fail: () => reject(new Error("offline")),
            arrive: resolve,
          });
        }),
    );
    const { result } = await renderHook(() => useVivaSetup(9));
    await act(async () => attempts[0].fail());
    expect(result.current.catalog).toBe("failed");

    await act(() => result.current.retryCatalog());

    // The retry is in flight: the old failure is no longer the answer.
    expect(result.current.catalog).toBe("loading");
    await act(async () => attempts[1].arrive());
    expect(result.current.catalog).toBe("ready");
  });

  test("an answer that arrives after the screen closed is ignored", async () => {
    let arrive: () => void = () => undefined;
    jest.spyOn(curriculum, "loadClass").mockReturnValue(
      new Promise((resolve) => {
        arrive = resolve;
      }),
    );
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    const { unmount } = await renderHook(() => useVivaSetup(8));

    await unmount();
    await act(async () => arrive());

    expect(errors).not.toHaveBeenCalled();
  });
});
