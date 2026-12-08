import { Platform } from "react-native";
import { create } from "zustand";

/**
 * How much of the tactile look a phone can draw.
 *
 * `full`: outer and inset shadows (`boxShadow`). Android 10 and later, and iOS.
 * `lite`: no `boxShadow` at all. Android 9 draws only outer shadows and
 * Android 8 and earlier draw none, so those phones get edges and the
 * system's own elevation instead.
 */
export type Tier = "full" | "lite";

/** Android 10: the first version that draws inset shadows. */
const FIRST_FULL_ANDROID_API = 29;

export function tierFor(os: string, version: string | number): Tier {
  if (os !== "android") return "full";
  return Number(version) >= FIRST_FULL_ANDROID_API ? "full" : "lite";
}

export const deviceTier: Tier = tierFor(Platform.OS, Platform.Version);

type TierState = {
  /** Set from the gallery, to see either tier on one phone. Never saved. */
  forced: Tier | null;
  force: (tier: Tier | null) => void;
};

export const useTierStore = create<TierState>((set) => ({
  forced: null,
  force: (forced) => set({ forced }),
}));

export function useTier(): Tier {
  return useTierStore((state) => state.forced) ?? deviceTier;
}
