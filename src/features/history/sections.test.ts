import { describeViva } from "@/lib/history/describe";
import type { VivaSessionSummary } from "@/types/viva";

import { sectionsOf } from "./sections";

const NOW = new Date("2026-11-21T12:00:00Z");

const row = (id: string, started_at: string) =>
  describeViva(
    {
      viva_session_id: id,
      title: id,
      topic: id,
      class_level: "8",
      started_at,
      session_type: "viva",
      status: "completed",
    } satisfies VivaSessionSummary,
    NOW,
  );

describe("sectionsOf", () => {
  it("puts the last seven days first, then one block per month", () => {
    const sections = sectionsOf(
      [
        row("a", "2026-11-20T10:00:00Z"),
        row("b", "2026-11-16T10:00:00Z"),
        row("c", "2026-11-05T10:00:00Z"),
        row("d", "2026-10-12T10:00:00Z"),
        row("e", "2026-10-02T10:00:00Z"),
        row("f", "2025-10-12T10:00:00Z"),
      ],
      NOW,
    );
    expect(
      sections.map((section) => [
        section.title,
        section.rows.map((viva) => viva.id),
      ]),
    ).toEqual([
      ["This week", ["a", "b"]],
      // The rest of this month, after the week, keeps the month's name.
      ["November", ["c"]],
      ["October", ["d", "e"]],
      // Another year says which year, so two Octobers never merge.
      ["October 2025", ["f"]],
    ]);
  });

  it("has no headings to show when there is nothing", () => {
    expect(sectionsOf([], NOW)).toEqual([]);
  });

  it("keeps a viva whose date cannot be read, under a plain heading", () => {
    expect(sectionsOf([row("x", "not a date")], NOW)[0].title).toBe("Earlier");
  });
});
