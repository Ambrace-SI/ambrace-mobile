import type {
  Consent,
  Me,
  ProfileChange,
  ProfileUpdate,
} from "@/types/profile";

import api from "./axios";

export const ME_PATH = "/api/v1/me";

/** Who is signed in, and whether they still need to finish onboarding. */
export async function getMe(): Promise<Me> {
  const response = await api.get<Me>(ME_PATH);
  return response.data;
}

/** Creates the profile at onboarding, or replaces it when the student edits it. */
export async function saveProfile(profile: ProfileUpdate): Promise<Me> {
  const response = await api.put<Me>(ME_PATH, profile);
  return response.data;
}

/** Changes only the details sent, so an old copy of the profile is safe. */
export async function changeProfile(changes: ProfileChange): Promise<Me> {
  const response = await api.patch<Me>(ME_PATH, changes);
  return response.data;
}

/** Records the consent and nothing else, so an old copy of the profile is safe. */
export async function saveConsent(consent: Consent): Promise<Me> {
  const response = await api.post<Me>(`${ME_PATH}/consent`, consent);
  return response.data;
}

/**
 * Deletes the account and everything stored about it. The server also removes
 * the sign-in account, so the phone never calls Amplify's deleteUser (a
 * Google sign-in is not allowed to). Safe to repeat: a retry finishes the job.
 * The client's 35-second timeout is longer than the server's 30-second limit.
 */
export async function deleteMe(): Promise<void> {
  await api.delete(ME_PATH);
}
