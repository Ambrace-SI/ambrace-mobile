import type { IconName } from "@/components/ui/icon-paths";

/** Words in a subject's id that say which icon stands for it. */
const FAMILIES: readonly (readonly [IconName, readonly string[]])[] = [
  ["calculate", ["mathematics", "accountancy"]],
  [
    "public",
    ["social", "geography", "history", "political", "economics", "sociology"],
  ],
  ["menu_book", ["english", "hindi", "sanskrit", "urdu"]],
  [
    "science",
    ["science", "physics", "chemistry", "biology", "biotechnology", "world"],
  ],
];

/**
 * The icon for a subject, from its catalog id ("social-science"). Subjects
 * outside the four families share one neutral icon.
 */
export function subjectIcon(subjectId: string | null | undefined): IconName {
  if (!subjectId) return "category";
  const id = subjectId.toLowerCase();
  const family = FAMILIES.find(([, words]) =>
    words.some((word) => id.includes(word)),
  );
  return family ? family[0] : "category";
}
