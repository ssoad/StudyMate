package org.armorclub.studymate.data.auth

import android.content.Context
import android.util.Log
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import kotlin.coroutines.cancellation.CancellationException

/**
 * Google sign-in through Android's Credential Manager. Returns a Google ID token
 * issued for the Web client ID, which the StudyMate server verifies
 * (grant_type=id_token in server.js).
 */
object GoogleSignIn {
    /** Web client ID of the Firebase project (Authentication → Google → Web SDK configuration). Public value. */
    private const val WEB_CLIENT_ID = "134528739418-7oa5et188apoqe42qhvuia02pjnjndfq.apps.googleusercontent.com"

    /** Success: the ID token. Failure with an empty message: the user closed the picker. */
    suspend fun requestIdToken(context: Context): Result<String> {
        val request = GetCredentialRequest.Builder()
            .addCredentialOption(GetSignInWithGoogleOption.Builder(WEB_CLIENT_ID).build())
            .build()
        return try {
            val credential = CredentialManager.create(context).getCredential(context, request).credential
            if (credential is CustomCredential && credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                Result.success(GoogleIdTokenCredential.createFrom(credential.data).idToken)
            } else {
                Result.failure(Exception("Google didn't return an account. Try again."))
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: GetCredentialCancellationException) {
            Result.failure(Exception(""))
        } catch (e: NoCredentialException) {
            Result.failure(Exception("No Google account on this phone. Add one in Settings, or sign in with email."))
        } catch (e: GetCredentialException) {
            Log.w("GoogleSignIn", "getCredential failed: ${e.type} ${e.message}")
            Result.failure(Exception("Couldn't open Google sign-in. Try again, or sign in with email."))
        } catch (e: Exception) {
            Log.w("GoogleSignIn", "Google sign-in failed", e)
            Result.failure(Exception("Google sign-in failed. Try again."))
        }
    }
}
