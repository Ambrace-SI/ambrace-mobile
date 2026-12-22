/**
 * A small catalog for tests: what the profile brings (a class's subjects and
 * the catalog version) and what the curriculum API answers for a subject.
 * Use it with:
 *
 *   jest.mock("@/lib/api/curriculum", () =>
 *     jest.requireActual("@/test-helpers/catalog").curriculumApi(),
 *   );
 */
import type { CurriculumChapter } from "@/lib/curriculum/types";
import type { Me } from "@/types/profile";

export const TEST_CLASS = 8;

export const TEST_CURRICULUM: NonNullable<Me["curriculum"]> = {
  catalog_version: "test-v1",
  subjects: [
    { id: "science", name: "Science", streams: [] },
    { id: "mathematics", name: "Mathematics", streams: [] },
  ],
};

const CHAPTERS: Record<string, CurriculumChapter[]> = {
  science: [
    {
      id: "ch-01-friction",
      name: "Friction",
      topics: [
        { id: "force-of-friction", name: "Force of friction" },
        {
          id: "factors-affecting-friction",
          name: "Factors affecting friction",
        },
        { id: "reducing-friction", name: "Reducing friction" },
      ],
    },
    {
      id: "ch-02-sound",
      name: "Sound",
      topics: [
        { id: "how-sound-is-produced", name: "How sound is produced" },
        { id: "pitch-and-loudness", name: "Pitch and loudness" },
      ],
    },
    { id: "ch-03-light", name: "Light", topics: [] },
  ],
  mathematics: [
    {
      id: "ch-01-rational-numbers",
      name: "Rational Numbers",
      topics: [{ id: "properties", name: "Properties of rational numbers" }],
    },
    { id: "ch-02-linear-equations", name: "Linear Equations", topics: [] },
  ],
};

export const chaptersOf = (subjectId: string): CurriculumChapter[] =>
  CHAPTERS[subjectId] ?? [];

/** The curriculum API module, answering from the catalog above. */
export const curriculumApi = () => ({
  getChapters: jest.fn(
    async (_version: string, _classLevel: number, subjectId: string) =>
      chaptersOf(subjectId),
  ),
});
