package expo.modules.ambracegoogleid

import android.util.Base64
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.security.SecureRandom

/**
 * "Sign in with Google" through Android's Credential Manager: the phone's own
 * account sheet, drawn over the app, with no browser.
 *
 * It only fetches a Google ID token. Turning that into an Ambrace session is
 * the app's and the server's job (src/lib/auth/google.ts).
 *
 * Errors carry one of two codes, so the app never has to read a message:
 * ERR_GOOGLE_CANCELED when the person closed the sheet, ERR_GOOGLE_UNAVAILABLE
 * for everything else (no Google Play services, no account, not configured).
 */
class AmbraceGoogleIdModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AmbraceGoogleId")

    // `serverClientId` is the Google *web* OAuth client: the token is made
    // for the server that will check it, not for this app.
    AsyncFunction("getIdToken") Coroutine { serverClientId: String ->
      val activity = appContext.currentActivity
        ?: throw unavailable("no_activity")
      // The option for a "Continue with Google" button, as Google's guide
      // asks: it also handles a phone with no Google account yet. The nonce
      // makes Google mint a token for this one request, never hand back one
      // it made earlier; the server refuses a token without one.
      val request = GetCredentialRequest.Builder()
        .addCredentialOption(
          GetSignInWithGoogleOption.Builder(serverClientId).setNonce(freshNonce()).build()
        )
        .build()
      try {
        val credential = CredentialManager.create(activity)
          .getCredential(activity, request)
          .credential
        if (credential !is CustomCredential ||
          credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
        ) {
          throw unavailable("unexpected_credential")
        }
        GoogleIdTokenCredential.createFrom(credential.data).idToken
      } catch (error: GetCredentialCancellationException) {
        throw CodedException("ERR_GOOGLE_CANCELED", "Google sign-in was closed.", null)
      } catch (error: GetCredentialException) {
        // `type` is a fixed library constant, never account data.
        throw unavailable(error.type)
      } catch (error: GoogleIdTokenParsingException) {
        throw unavailable("unreadable_token")
      }
    }

    // Forgets which Google account was used, so the next sign-in asks again
    // instead of silently reusing it. Called at sign-out.
    AsyncFunction("clear") Coroutine { ->
      val context = appContext.reactContext ?: return@Coroutine
      try {
        CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest())
      } catch (error: Exception) {
        // Nothing to forget, or no provider: sign-out carries on.
      }
    }
  }

  /** 32 random bytes as URL-safe text, as Google's guide generates it. */
  private fun freshNonce(): String {
    val bytes = ByteArray(32)
    SecureRandom().nextBytes(bytes)
    return Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
  }

  private fun unavailable(reason: String) =
    CodedException("ERR_GOOGLE_UNAVAILABLE", "Google sign-in is unavailable ($reason).", null)
}
