import AsyncStorage from "@react-native-async-storage/async-storage";

import { CATALOG_ID, CATALOG_VERSION } from "@/lib/curriculum/selectors";
import type { CurriculumSelection } from "@/lib/curriculum/types";

import { useRecentChapters, withRecent } from "./recent-chapters";

const STORAGE_KEY = "ambrace:recent-chapters";

function chapter(id: string, topics: string[] = []): CurriculumSelection {
  return {
    catalog_id: CATALOG_ID,
    catalog_version: CATALOG_VERSION,
    class_level: 8,
    subject_id: "science",
    subject_name: "Science",
    chapters: [
      {
        id,
        name: `Chapter ${id}`,
        topics: topics.map((name) => ({ id: name, name })),
      },
    ],
  };
}

beforeEach(async () => {
  await AsyncStorage.clear();
  useRecentChapters.setState({ recent: [] });
});

describe("withRecent", () => {
  it("puts the newest chapter first and keeps the whole chapter, not that day's topics", () => {
    const recent = withRecent([], chapter("a", ["friction"]), "2026-12-06");
    expect(recent).toHaveLength(1);
    expect(recent[0].selection.chapters[0].topics).toEqual([]);
  });

  it("moves a repeated chapter to the front instead of listing it twice", () => {
    let recent = withRecent([], chapter("a"), "2026-12-01");
    recent = withRecent(recent, chapter("b"), "2026-12-02");
    recent = withRecent(recent, chapter("a"), "2026-12-03");
    expect(recent.map((entry) => entry.selection.chapters[0].id)).toEqual([
      "a",
      "b",
    ]);
    expect(recent[0].usedAt).toBe("2026-12-03");
  });

  it("keeps only the last four", () => {
    let recent = withRecent([], chapter("1"), "d");
    for (const id of ["2", "3", "4", "5"])
      recent = withRecent(recent, chapter(id), "d");
    expect(recent.map((entry) => entry.selection.chapters[0].id)).toEqual([
      "5",
      "4",
      "3",
      "2",
    ]);
  });
});

describe("useRecentChapters", () => {
  it("remembers a chapter on the phone and reads it back", async () => {
    useRecentChapters.getState().remember(chapter("a"));
    useRecentChapters.setState({ recent: [] });
    await useRecentChapters.getState().load();
    expect(
      useRecentChapters.getState().recent[0].selection.chapters[0].id,
    ).toBe("a");
  });

  it("drops entries from an older catalog and anything malformed", async () => {
    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        {
          selection: { ...chapter("old"), catalog_version: "0" },
          usedAt: "2026-01-01",
        },
        { nonsense: true },
        { selection: chapter("good"), usedAt: "2026-12-06" },
      ]),
    );
    await useRecentChapters.getState().load();
    expect(
      useRecentChapters
        .getState()
        .recent.map((entry) => entry.selection.chapters[0].id),
    ).toEqual(["good"]);
  });

  it("offers nothing when storage holds something unreadable", async () => {
    await AsyncStorage.setItem(STORAGE_KEY, "{not json");
    await useRecentChapters.getState().load();
    expect(useRecentChapters.getState().recent).toEqual([]);
  });

  it("clears on sign-out so the next student sees none of it", async () => {
    useRecentChapters.getState().remember(chapter("a"));
    useRecentChapters.getState().clear();
    expect(useRecentChapters.getState().recent).toEqual([]);
    expect(await AsyncStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});
