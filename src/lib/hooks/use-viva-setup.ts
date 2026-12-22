import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { getChapters } from "@/lib/api/curriculum";
import {
  getCurriculumSelection,
  getSelectionView,
  initialSelection,
  selectionReducer,
  type Catalog,
  type SelectionAction,
} from "@/lib/curriculum/selection";
import { ME_KEY } from "@/lib/hooks/use-me";
import type { Me } from "@/types/profile";

const CURRICULUM_KEY = ["curriculum"] as const;

/**
 * Everything the setup screen needs to choose what a viva is about.
 *
 * The class is not a choice here: it comes from the student's profile, and it
 * decides which subjects exist. The subject list arrives with the profile as
 * `known`, so listing subjects costs no request. A subject's chapters are
 * fetched when it is opened, once per catalog version.
 *
 * `subjectIds` are the subjects the student said they study. They only narrow
 * what is offered, and an empty or stale list offers everything.
 */
export function useVivaSetup(
  classLevel: number,
  known: Me["curriculum"],
  subjectIds: readonly string[] = [],
) {
  const queryClient = useQueryClient();
  const [selection, setSelection] = useState({
    ...initialSelection,
    classLevel,
  });

  const version = known?.catalog_version;
  const subjectId = selection.subjectId;
  const chaptersQuery = useQuery({
    queryKey: [...CURRICULUM_KEY, version, classLevel, subjectId],
    queryFn: () => getChapters(version!, classLevel, subjectId),
    enabled: Boolean(version && subjectId),
    // One version of a subject never changes.
    staleTime: Infinity,
  });

  const catalog: Catalog = {
    subjects: known?.subjects ?? [],
    chapters: chaptersQuery.data ?? [],
  };
  const view = getSelectionView(selection, catalog);
  const mine = view.subjects.filter((subject) =>
    subjectIds.includes(subject.id),
  );
  const chaptersFailed =
    !chaptersQuery.data && chaptersQuery.isError && !chaptersQuery.isFetching;

  return {
    /** The subject list only: one subject failing leaves the rest usable. */
    catalog: known ? ("ready" as const) : ("failed" as const),
    /** Whether the chosen subject's chapters are still on their way. */
    chaptersLoading:
      Boolean(subjectId) && !chaptersQuery.data && !chaptersFailed,
    chaptersFailed,
    /** Asks again, with the profile first: it brings the current version. */
    retryCatalog: () => {
      void queryClient.invalidateQueries({ queryKey: ME_KEY });
      void queryClient.invalidateQueries({ queryKey: CURRICULUM_KEY });
    },
    selection,
    select: (action: SelectionAction) =>
      setSelection((state) =>
        selectionReducer(state, action, catalog.chapters),
      ),
    subjects: mine.length ? mine : view.subjects,
    subject: view.subject,
    chapters: view.chapters,
    chapter: view.selectedChapters[0],
    chosen: selection.chapters[0],
    /** The finished choice, or null until a subject and a chapter are picked. */
    resolved: getCurriculumSelection(selection, catalog),
  };
}

export type VivaSetup = ReturnType<typeof useVivaSetup>;
