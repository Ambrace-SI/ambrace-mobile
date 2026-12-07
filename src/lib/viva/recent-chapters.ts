import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

import { CATALOG_VERSION } from "@/lib/curriculum/selectors";
import type { CurriculumSelection } from "@/lib/curriculum/types";

/** Kept on this phone only, so home can offer the same chapter again. */
const STORAGE_KEY = "ambrace:recent-chapters";
const KEPT = 4;

export type RecentChapter = {
  /** The whole chapter, without the topics picked that day. */
  selection: CurriculumSelection;
  usedAt: string;
};

type RecentState = {
  recent: RecentChapter[];
  load: () => Promise<void>;
  remember: (selection: CurriculumSelection) => void;
  /** On sign-out: the next student on this phone must not see these. */
  clear: () => void;
};

const chapterKey = (selection: CurriculumSelection) =>
  `${selection.class_level}/${selection.subject_id}/${selection.chapters[0]?.id}`;

function isRecent(value: unknown): value is RecentChapter {
  const entry = value as RecentChapter | null;
  return (
    typeof entry?.usedAt === "string" &&
    typeof entry.selection?.subject_id === "string" &&
    typeof entry.selection.subject_name === "string" &&
    typeof entry.selection.class_level === "number" &&
    Array.isArray(entry.selection.chapters) &&
    typeof entry.selection.chapters[0]?.id === "string" &&
    typeof entry.selection.chapters[0]?.name === "string"
  );
}

/** Newest first, one entry per chapter, and nothing from an older catalog. */
export function withRecent(
  recent: RecentChapter[],
  selection: CurriculumSelection,
  usedAt: string,
): RecentChapter[] {
  const whole: CurriculumSelection = {
    ...selection,
    chapters: selection.chapters
      .slice(0, 1)
      .map((chapter) => ({ ...chapter, topics: [] })),
  };
  return [
    { selection: whole, usedAt },
    ...recent.filter(
      (entry) => chapterKey(entry.selection) !== chapterKey(whole),
    ),
  ].slice(0, KEPT);
}

export const useRecentChapters = create<RecentState>((set, get) => ({
  recent: [],
  load: async () => {
    try {
      const stored: unknown = JSON.parse(
        (await AsyncStorage.getItem(STORAGE_KEY)) ?? "[]",
      );
      if (!Array.isArray(stored)) return;
      set({
        recent: stored
          .filter(isRecent)
          .filter(
            (entry) => entry.selection.catalog_version === CATALOG_VERSION,
          )
          .slice(0, KEPT),
      });
    } catch {
      // Unreadable storage only means nothing is offered again.
    }
  },
  remember: (selection) => {
    const recent = withRecent(
      get().recent,
      selection,
      new Date().toISOString(),
    );
    set({ recent });
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(recent)).catch(() => {});
  },
  clear: () => {
    set({ recent: [] });
    AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
  },
}));
