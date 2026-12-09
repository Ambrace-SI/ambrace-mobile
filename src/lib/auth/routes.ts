/** Every screen address in one place, so a rename is one edit. */
export const HOME_PATH = "/" as const;
export const SIGN_IN_PATH = "/sign-in" as const;
export const SIGN_UP_PATH = "/sign-up" as const;
export const RESET_PASSWORD_PATH = "/reset-password" as const;
export const ONBOARDING_PATH = "/onboarding" as const;
export const VIVA_PATH = "/viva" as const;
export const PROFILE_PATH = "/profile" as const;
export const DELETE_ACCOUNT_PATH = "/delete-account" as const;
export const JOIN_PATH = "/join" as const;

export function reportPath(sessionId: string): string {
  return `/report/${encodeURIComponent(sessionId)}`;
}

export function studentGroupPath(groupId: string): string {
  return `/group/${encodeURIComponent(groupId)}`;
}

export function joinPath(code: string): string {
  return `/join?code=${encodeURIComponent(code)}`;
}
