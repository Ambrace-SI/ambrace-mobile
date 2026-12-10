import api from "./axios";

export type GoogleSignInRoute = {
  /** The account to sign in as, with the same Google ID token. */
  username: string;
};

/**
 * Asks the server which account a Google ID token belongs to. It creates the
 * account for a first-time student. It does not sign anyone in: Cognito does,
 * after checking the same token itself.
 */
export async function routeGoogleSignIn(
  idToken: string,
): Promise<GoogleSignInRoute> {
  const response = await api.post<GoogleSignInRoute>("/api/v1/auth/google", {
    id_token: idToken,
  });
  return response.data;
}
