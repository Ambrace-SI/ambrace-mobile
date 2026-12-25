import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { getMe, saveConsent, saveProfile } from "@/lib/api/me";
import type { Consent, Me, ProfileUpdate } from "@/types/profile";

export const ME_KEY = ["me"] as const;

/** The signed-in student and their profile. Shared by every screen. */
export function useMe(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: getMe,
    enabled: options.enabled ?? true,
  });
}

/** Saves the profile and updates every screen that shows it. */
export function useSaveProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (profile: ProfileUpdate) => saveProfile(profile),
    onSuccess: (me: Me) => queryClient.setQueryData(ME_KEY, me),
  });
}

/** Records the consent of someone who already has a profile. */
export function useSaveConsent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (consent: Consent) => saveConsent(consent),
    onSuccess: (me: Me) => queryClient.setQueryData(ME_KEY, me),
    // It may be refused because the account changed on another device: the
    // fresh profile then brings the right sentence, or none.
    onError: () => void queryClient.invalidateQueries({ queryKey: ME_KEY }),
  });
}
