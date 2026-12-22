import type { CurriculumChapter } from "@/lib/curriculum/types";

import api from "./axios";

/**
 * One subject's chapters and topics. The address carries the catalog version
 * that arrived with the profile, so one answer is good for as long as that
 * version is current.
 */
export async function getChapters(
  version: string,
  classLevel: number,
  subjectId: string,
): Promise<CurriculumChapter[]> {
  const response = await api.get<{ chapters: CurriculumChapter[] }>(
    `/api/v1/curriculum/${version}/classes/${classLevel}/subjects/${subjectId}`,
  );
  return response.data.chapters;
}
