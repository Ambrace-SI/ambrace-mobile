import api from "@/lib/api/axios";

/** What went wrong, in the server's words (AMBRACE-114). */
export type ProblemReason = "wrong" | "inappropriate" | "unsafe" | "other";

/** The conversation itself, or the report written about it. */
export type ProblemWhere = "live" | "report";

export type ProblemReport = {
  reason: ProblemReason;
  where: ProblemWhere;
  /** The student's own words, up to 500 characters. Sent only to Ambrace. */
  note?: string;
  /** How far into the viva, when sent from the live screen. */
  at_seconds?: number;
};

/** The longest note the server keeps. */
export const NOTE_LIMIT = 500;

/**
 * Tells Ambrace about something it said in this viva. The server keeps a
 * pointer to the viva, never a copy of it, and checks the viva is the
 * student's own.
 */
export async function reportProblem(
  sessionId: string,
  report: ProblemReport,
): Promise<void> {
  const note = report.note?.trim();
  await api.post(`/api/v1/viva/${sessionId}/report-problem`, {
    reason: report.reason,
    where: report.where,
    ...(note ? { note } : {}),
    ...(report.at_seconds === undefined
      ? {}
      : {
          at_seconds: Math.max(
            0,
            Math.min(3600, Math.round(report.at_seconds)),
          ),
        }),
  });
}
