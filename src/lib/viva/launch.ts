import { create } from "zustand";

import type { CurriculumSelection } from "@/lib/curriculum/types";
import type { StudentAssignment } from "@/types/assignments";

/** What the student asked to be examined on, handed from home to the viva screen. */
export type VivaLaunch =
  | { kind: "practice"; selection: CurriculumSelection }
  | { kind: "assigned"; assignment: StudentAssignment };

type LaunchState = {
  launch: VivaLaunch | null;
  /** Why the last viva stopped, shown once on home. */
  lastError: string | null;
  setLaunch: (launch: VivaLaunch) => void;
  /** Taken exactly once, so reopening the screen can never start a second viva. */
  takeLaunch: () => VivaLaunch | null;
  setLastError: (error: string | null) => void;
};

export const useVivaLaunch = create<LaunchState>((set, get) => ({
  launch: null,
  lastError: null,
  setLaunch: (launch) => set({ launch }),
  takeLaunch: () => {
    const { launch } = get();
    set({ launch: null });
    return launch;
  },
  setLastError: (lastError) => set({ lastError }),
}));

export function launchSelection(launch: VivaLaunch): CurriculumSelection {
  return launch.kind === "practice"
    ? launch.selection
    : launch.assignment.curriculum_selection;
}
