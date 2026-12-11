package expo.modules.googlecredential

import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * "Continue with Google" for the Android app: Google's account sheet (Credential Manager's Sign in
 * with Google), returning the Google ID token for our web OAuth client (`serverClientId`). The app
 * sends that token to Better Auth (/api/auth/sign-in/social), which checks it was issued for the web
 * client. Nothing else: no access tokens, no scopes, nothing stored here.
 */
class GoogleCredentialModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GoogleCredential")

    AsyncFunction("signIn") Coroutine { serverClientId: String ->
      val activity = appContext.currentActivity ?: throw CodedException("ERR_NO_ACTIVITY", "The app isn't in the foreground.", null)
      val option = GetSignInWithGoogleOption.Builder(serverClientId).build()
      val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
      val result = try {
        CredentialManager.create(activity).getCredential(activity, request)
      } catch (error: GetCredentialCancellationException) {
        throw CodedException("ERR_CANCELLED", "Google sign-in was cancelled.", error)
      } catch (error: NoCredentialException) {
        throw CodedException("ERR_NO_ACCOUNT", "No Google account on this device.", error)
      } catch (error: GetCredentialException) {
        throw CodedException("ERR_FAILED", error.message ?: "Google sign-in failed.", error)
      }
      val credential = result.credential
      if (credential !is CustomCredential || credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
        throw CodedException("ERR_FAILED", "Google didn't return an ID token.", null)
      }
      mapOf("idToken" to GoogleIdTokenCredential.createFrom(credential.data).idToken)
    }
  }
}
