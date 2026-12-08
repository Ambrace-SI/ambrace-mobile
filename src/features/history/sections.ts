import type { VivaRow } from "@/lib/history/describe";

/** One block of the list: the last seven days, or one month. */
export type VivaSection = { title: string; rows: VivaRow[] };

export const THIS_WEEK = "This week";

const MONTH = new Intl.DateTimeFormat("en-IN", { month: "long" });
const MONTH_AND_YEAR = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
});

/** "November" this year, "October 2025" for an older one. */
function monthTitle(startedAt: string, now: Date): string {
  const date = new Date(startedAt);
  if (Number.isNaN(date.getTime())) return "Earlier";
  return (
    date.getFullYear() === now.getFullYear() ? MONTH : MONTH_AND_YEAR
  ).format(date);
}

/**
 * Splits the list, already newest first, into "This week" and then one block
 * per month. The order of the rows is kept; only the headings are added.
 */
export function sectionsOf(
  rows: readonly VivaRow[],
  now = new Date(),
): VivaSection[] {
  const sections: VivaSection[] = [];
  for (const row of rows) {
    const title = row.recent ? THIS_WEEK : monthTitle(row.startedAt, now);
    const last = sections.at(-1);
    if (last?.title === title) last.rows.push(row);
    else sections.push({ title, rows: [row] });
  }
  return sections;
}
