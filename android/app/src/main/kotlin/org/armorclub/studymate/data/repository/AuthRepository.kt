package org.armorclub.studymate.data.repository

import android.content.Context
import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.armorclub.studymate.BuildConfig
import org.armorclub.studymate.data.BundledCourses
import org.armorclub.studymate.data.model.AuthTokenResponse
import org.armorclub.studymate.data.model.UserProfile
import java.util.concurrent.TimeUnit

class AuthRepository(
    private val context: Context,
    private val courseRepository: CourseRepository
) {
    private val prefs = context.getSharedPreferences("studymate_auth", Context.MODE_PRIVATE)
    private val json = Json { ignoreUnknownKeys = true; isLenient = true }

    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(5, TimeUnit.SECONDS)
        .readTimeout(5, TimeUnit.SECONDS)
        .build()

    private val _currentUser = MutableStateFlow<UserProfile?>(null)
    val currentUser: StateFlow<UserProfile?> = _currentUser.asStateFlow()

    private val _isLoggedIn = MutableStateFlow(false)
    val isLoggedIn: StateFlow<Boolean> = _isLoggedIn.asStateFlow()

    init {
        loadPersistedUser()
    }

    private fun loadPersistedUser() {
        val token = prefs.getString("access_token", null)
        val email = prefs.getString("user_email", null)
        val id = prefs.getString("user_id", null)
        val fullName = prefs.getString("user_name", "NiyogNest Student") ?: "NiyogNest Student"
        val role = prefs.getString("user_role", "student") ?: "student"
        val points = prefs.getInt("user_points", 120)

        // Security check: Clean any legacy demo credentials in release production builds
        if (!BuildConfig.DEBUG && (id == "demo-student-id-001" || id == "offline-demo-id" || token == "demo_token_offline" || token == "offline_demo_token" || email == "demo@studymate.org")) {
            prefs.edit().clear().apply()
            _currentUser.value = null
            _isLoggedIn.value = false
            return
        }

        // A token past its expiry can't be used or refreshed: start signed out instead of
        // showing a signed-in shell whose every request fails with 401.
        if (!token.isNullOrBlank() && isExpired(token)) {
            Log.i("AuthRepository", "Stored session expired; signing out")
            prefs.edit().clear().apply()
            _currentUser.value = null
            _isLoggedIn.value = false
            return
        }

        if (!token.isNullOrBlank() && !email.isNullOrBlank() && !id.isNullOrBlank()) {
            val user = UserProfile(
                id = id,
                email = email,
                fullName = fullName,
                role = role,
                points = points
            )
            _currentUser.value = user
            _isLoggedIn.value = true
        } else if (BuildConfig.DEBUG) {
            // Default demo logged in user ONLY for local debug experience
            val defaultDemo = UserProfile(
                id = "demo-student-id-001",
                email = "demo@studymate.org",
                fullName = "Demo Student",
                role = "student",
                points = 150,
                bio = "Complexity IT Exam Aspirant"
            )
            _currentUser.value = defaultDemo
            _isLoggedIn.value = true
            persistUser("demo_token_offline", defaultDemo)
        } else {
            // Production Release: clean unauthenticated state
            _currentUser.value = null
            _isLoggedIn.value = false
        }
    }

    private fun persistUser(token: String, user: UserProfile) {
        prefs.edit()
            .putString("access_token", token)
            .putString("user_id", user.id)
            .putString("user_email", user.email)
            .putString("user_name", user.fullName)
            .putString("user_role", user.role)
            .putInt("user_points", user.points)
            .apply()
        _currentUser.value = user
        _isLoggedIn.value = true
    }

    suspend fun signIn(email: String, password: String): Result<UserProfile> = withContext(Dispatchers.IO) {
        val cleanEmail = email.trim().lowercase()
        if (cleanEmail.isBlank() || !android.util.Patterns.EMAIL_ADDRESS.matcher(cleanEmail).matches()) {
            return@withContext Result.failure(IllegalArgumentException("Please enter a valid email address."))
        }
        if (password.isBlank() || password.length < 6) {
            return@withContext Result.failure(IllegalArgumentException("Password must be at least 6 characters."))
        }

        val bodyJson = buildJsonObject {
            put("email", cleanEmail)
            put("password", password)
        }.toString()
        tokenSignIn("password", bodyJson, cleanEmail)
    }

    /** Signs in with a Google ID token from Credential Manager (server: grant_type=id_token). */
    suspend fun signInWithGoogle(idToken: String): Result<UserProfile> = withContext(Dispatchers.IO) {
        val bodyJson = buildJsonObject {
            put("provider", "google")
            put("id_token", idToken)
        }.toString()
        tokenSignIn("id_token", bodyJson, null)
    }

    private suspend fun tokenSignIn(grantType: String, bodyJson: String, fallbackEmail: String?): Result<UserProfile> {
        try {
            val baseUrl = courseRepository.getBaseUrl().trimEnd('/')
            val url = "$baseUrl/auth/v1/token?grant_type=$grantType"

            val request = Request.Builder()
                .url(url)
                .post(bodyJson.toRequestBody("application/json".toMediaType()))
                .addHeader("Content-Type", "application/json")
                .addHeader("apikey", BundledCourses.SUPABASE_ANON_KEY)
                .build()

            val response = httpClient.newCall(request).execute()
            val respBody = response.body?.string() ?: ""

            if (!response.isSuccessful) {
                val errorMsg = try {
                    val parsed = json.decodeFromString<AuthTokenResponse>(respBody)
                    parsed.errorDescription ?: parsed.message ?: parsed.msg ?: "Invalid login credentials (code ${response.code})"
                } catch (e: Exception) {
                    "Login failed (code ${response.code})"
                }
                return Result.failure(Exception(errorMsg))
            }

            val authResp = json.decodeFromString<AuthTokenResponse>(respBody)
            val token = authResp.accessToken
                ?: return Result.failure(Exception("Sign-in response had no session. Try again."))
            val userId = authResp.user?.id ?: "user_${System.currentTimeMillis()}"
            val email = authResp.user?.email?.takeIf { it.isNotBlank() }?.lowercase() ?: fallbackEmail.orEmpty()
            val name = authResp.user?.userMeta("full_name")?.takeIf { it.isNotBlank() } ?: email.substringBefore('@')
            val role = authResp.user?.appMeta("role") ?: "student"

            val profile = UserProfile(
                id = userId,
                email = email,
                fullName = name,
                role = role,
                points = 0 // replaced below with the server value
            )

            // Load real name/points before switching the UI to signed-in; once it switches,
            // the caller's (sign-in form's) coroutine scope is cancelled.
            val row = fetchProfileRow(userId, token)
            val withServerData = profile.copy(
                fullName = row?.fullName?.takeIf { it.isNotBlank() } ?: profile.fullName,
                points = row?.points ?: profile.points,
                bio = row?.bio,
                avatarUrl = row?.avatarUrl?.takeIf { it.isNotBlank() }
            )
            persistUser(token, withServerData)
            return Result.success(withServerData)
        } catch (e: kotlin.coroutines.cancellation.CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e("AuthRepository", "Sign in error", e)
            return Result.failure(e)
        }
    }

    suspend fun signUp(email: String, password: String, fullName: String): Result<UserProfile> = withContext(Dispatchers.IO) {
        val cleanEmail = email.trim().lowercase()
        val cleanName = fullName.trim()
        if (cleanName.isBlank()) {
            return@withContext Result.failure(IllegalArgumentException("Please enter your full name."))
        }
        if (cleanEmail.isBlank() || !android.util.Patterns.EMAIL_ADDRESS.matcher(cleanEmail).matches()) {
            return@withContext Result.failure(IllegalArgumentException("Please enter a valid email address."))
        }
        if (password.isBlank() || password.length < 6) {
            return@withContext Result.failure(IllegalArgumentException("Password must be at least 6 characters."))
        }

        try {
            val baseUrl = courseRepository.getBaseUrl().trimEnd('/')
            val url = "$baseUrl/auth/v1/signup"

            val bodyJson = buildJsonObject {
                put("email", cleanEmail)
                put("password", password)
                putJsonObject("data") {
                    put("full_name", cleanName)
                }
            }.toString()

            val request = Request.Builder()
                .url(url)
                .post(bodyJson.toRequestBody("application/json".toMediaType()))
                .addHeader("Content-Type", "application/json")
                .addHeader("apikey", BundledCourses.SUPABASE_ANON_KEY)
                .build()

            val response = httpClient.newCall(request).execute()
            val respBody = response.body?.string() ?: ""

            if (!response.isSuccessful) {
                val errorMsg = try {
                    val parsed = json.decodeFromString<AuthTokenResponse>(respBody)
                    parsed.errorDescription ?: parsed.message ?: parsed.msg ?: "Registration failed (code ${response.code})"
                } catch (e: Exception) {
                    "Registration failed (code ${response.code})"
                }
                return@withContext Result.failure(Exception(errorMsg))
            }

            val authResp = json.decodeFromString<AuthTokenResponse>(respBody)
            val token = authResp.accessToken
                ?: return@withContext Result.failure(Exception("Account created. Sign in to continue."))
            val userId = authResp.user?.id ?: "user_${System.currentTimeMillis()}"

            val profile = UserProfile(
                id = userId,
                email = cleanEmail,
                fullName = cleanName.ifBlank { cleanEmail.substringBefore('@') },
                role = "student",
                points = 0
            )

            persistUser(token, profile)
            Result.success(profile)
        } catch (e: kotlin.coroutines.cancellation.CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.e("AuthRepository", "Sign up error", e)
            Result.failure(e)
        }
    }

    suspend fun signInAsDemo(): Result<UserProfile> {
        if (!BuildConfig.DEBUG) {
            return Result.failure(IllegalStateException("Demo sign-in is disabled in production release builds."))
        }
        val result = signIn("demo@studymate.org", "demopassword123")
        return if (result.isSuccess) {
            result
        } else {
            val offlineDemo = UserProfile(
                id = "offline-demo-id",
                email = "demo@studymate.org",
                fullName = "Demo Student",
                role = "student",
                points = 180,
                bio = "Complexity IT Exam Aspirant (Offline Mode)"
            )
            persistUser("offline_demo_token", offlineDemo)
            Result.success(offlineDemo)
        }
    }

    /** Permanently deletes the signed-in account on the server, then signs out. Returns an error message, or null. */
    suspend fun deleteAccount(): String? = withContext(Dispatchers.IO) {
        val token = getAuthToken() ?: return@withContext "Sign in first"
        try {
            val baseUrl = courseRepository.getBaseUrl().trimEnd('/')
            val request = Request.Builder()
                .url("$baseUrl/api/account/delete")
                .post("""{"confirm":"DELETE"}""".toRequestBody("application/json".toMediaType()))
                .addHeader("Authorization", "Bearer $token")
                .build()
            httpClient.newCall(request).execute().use { resp ->
                if (!resp.isSuccessful) {
                    val msg = runCatching {
                        json.parseToJsonElement(resp.body?.string().orEmpty())
                            .jsonObject["error"]?.jsonPrimitive?.content
                    }.getOrNull()
                    return@withContext msg ?: "Couldn't delete your account (code ${resp.code})"
                }
            }
            withContext(Dispatchers.Main) { signOut() }
            null
        } catch (e: Exception) {
            "Couldn't delete your account: ${e.localizedMessage ?: "network error"}"
        }
    }

    fun signOut() {
        prefs.edit().clear().apply()
        _currentUser.value = null
        _isLoggedIn.value = false
    }

    fun getAuthToken(): String? {
        return prefs.getString("access_token", null)
    }

    /** Seconds since epoch when [token] expires, from its JWT `exp` claim; null if it has none. */
    private fun expiryOf(token: String): Long? = try {
        val part = token.split('.').getOrNull(1) ?: return null
        val payload = String(android.util.Base64.decode(part, android.util.Base64.URL_SAFE or android.util.Base64.NO_PADDING or android.util.Base64.NO_WRAP))
        json.parseToJsonElement(payload).let { el ->
            (el as? kotlinx.serialization.json.JsonObject)?.get("exp")
                ?.let { (it as? kotlinx.serialization.json.JsonPrimitive)?.content?.toDoubleOrNull()?.toLong() }
        }
    } catch (e: Exception) {
        null
    }

    private fun isExpired(token: String): Boolean =
        expiryOf(token)?.let { System.currentTimeMillis() / 1000 >= it } ?: false

    /**
     * Swaps a still-valid token for a fresh one (server: grant_type=refresh_token), so an
     * active student never hits the 30-day expiry. Returns the new token, or null.
     */
    private fun renewToken(token: String): String? = try {
        val baseUrl = courseRepository.getBaseUrl().trimEnd('/')
        val body = buildJsonObject { put("refresh_token", token) }.toString()
        val request = Request.Builder()
            .url("$baseUrl/auth/v1/token?grant_type=refresh_token")
            .post(body.toRequestBody("application/json".toMediaType()))
            .addHeader("Content-Type", "application/json")
            .addHeader("apikey", BundledCourses.SUPABASE_ANON_KEY)
            .build()
        httpClient.newCall(request).execute().use { resp ->
            if (!resp.isSuccessful) return@use null
            json.decodeFromString<AuthTokenResponse>(resp.body?.string().orEmpty()).accessToken
        }?.also { fresh ->
            prefs.edit().putString("access_token", fresh).apply()
            Log.i("AuthRepository", "Session renewed")
        }
    } catch (e: Exception) {
        Log.w("AuthRepository", "Session renew skipped: ${e.message}")
        null
    }

    private val sessionScope = CoroutineScope(kotlinx.coroutines.SupervisorJob() + Dispatchers.IO)
    @Volatile private var lastUnauthorizedCheck = 0L

    /**
     * Called by data repositories when the server answers 401 to a signed-in request.
     * Re-validates the session (at most once a minute); if the server rejects it, the
     * user is signed out so screens show the sign-in prompt instead of empty lists.
     */
    fun onUnauthorized() {
        if (!_isLoggedIn.value) return
        val now = System.currentTimeMillis()
        if (now - lastUnauthorizedCheck < 60_000) return
        lastUnauthorizedCheck = now
        sessionScope.launch { validateSession() }
    }

    /**
     * Verifies the stored access token with the server. If the server explicitly
     * rejects it (401 — e.g. after the signing secret was rotated), the local session
     * is cleared so the user is asked to sign in again instead of silently failing to sync.
     * Network errors keep the session (offline use).
     */
    suspend fun validateSession() = withContext(Dispatchers.IO) {
        val token = getAuthToken()
        if (token.isNullOrBlank() || token == "offline_demo_token" || token == "demo_token_offline") return@withContext
        if (isExpired(token)) {
            Log.i("AuthRepository", "Stored session expired; signing out")
            withContext(Dispatchers.Main) { signOut() }
            return@withContext
        }
        // Renew quietly once fewer than 10 days are left.
        val left = expiryOf(token)?.minus(System.currentTimeMillis() / 1000)
        val current = if (left != null && left < 10L * 24 * 3600) renewToken(token) ?: token else token
        try {
            val baseUrl = courseRepository.getBaseUrl().trimEnd('/')
            val request = Request.Builder()
                .url("$baseUrl/auth/v1/user")
                .get()
                .addHeader("Authorization", "Bearer $current")
                .build()
            httpClient.newCall(request).execute().use { resp ->
                if (resp.code == 401) {
                    Log.i("AuthRepository", "Stored session rejected by server; signing out")
                    withContext(Dispatchers.Main) { signOut() }
                    return@withContext
                }
            }
            refreshProfile()
        } catch (e: Exception) {
            Log.w("AuthRepository", "Session check skipped: ${e.message}")
        }
    }

    private fun fetchProfileRow(userId: String, token: String): org.armorclub.studymate.data.model.ProfileRow? = try {
        val baseUrl = courseRepository.getBaseUrl().trimEnd('/')
        val request = Request.Builder()
            .url("$baseUrl/rest/v1/profiles?id=eq.$userId&select=full_name,points,bio,avatar_url")
            .get()
            .addHeader("apikey", BundledCourses.SUPABASE_ANON_KEY)
            .addHeader("Authorization", "Bearer $token")
            .build()
        httpClient.newCall(request).execute().use { resp ->
            if (!resp.isSuccessful) null
            else json.decodeFromString<List<org.armorclub.studymate.data.model.ProfileRow>>(resp.body?.string().orEmpty()).firstOrNull()
        }
    } catch (e: Exception) {
        Log.w("AuthRepository", "Profile fetch skipped: ${e.message}")
        null
    }

    /** Loads the signed-in user's real name and points from the server. Network errors are ignored. */
    suspend fun refreshProfile() = withContext(Dispatchers.IO) {
        val current = _currentUser.value ?: return@withContext
        val token = getAuthToken() ?: return@withContext
        val row = fetchProfileRow(current.id, token) ?: return@withContext
        val updated = current.copy(
            fullName = row.fullName?.takeIf { it.isNotBlank() } ?: current.fullName,
            points = row.points ?: current.points,
            bio = row.bio,
            avatarUrl = row.avatarUrl?.takeIf { it.isNotBlank() }
        )
        prefs.edit().putString("user_name", updated.fullName).putInt("user_points", updated.points).apply()
        _currentUser.value = updated
    }

    /** Saves the signed-in user's name and bio. Returns an error message, or null on success. */
    suspend fun updateProfile(fullName: String, bio: String): String? = withContext(Dispatchers.IO) {
        val current = _currentUser.value ?: return@withContext "Sign in first"
        val token = getAuthToken() ?: return@withContext "Sign in first"
        val name = fullName.trim()
        if (name.length < 2) return@withContext "Enter your name (at least 2 characters)"
        try {
            val baseUrl = courseRepository.getBaseUrl().trimEnd('/')
            val body = buildJsonObject {
                put("full_name", name.take(60))
                put("bio", bio.trim().take(300))
            }.toString()
            val request = Request.Builder()
                .url("$baseUrl/rest/v1/profiles?id=eq.${current.id}")
                .patch(body.toRequestBody("application/json".toMediaType()))
                .addHeader("apikey", BundledCourses.SUPABASE_ANON_KEY)
                .addHeader("Authorization", "Bearer $token")
                .addHeader("Prefer", "return=minimal")
                .build()
            httpClient.newCall(request).execute().use { resp ->
                if (!resp.isSuccessful) return@withContext "Couldn't save (code ${resp.code})"
            }
            val updated = current.copy(fullName = name.take(60), bio = bio.trim().take(300))
            prefs.edit().putString("user_name", updated.fullName).apply()
            _currentUser.value = updated
            null
        } catch (e: Exception) {
            "Couldn't save: ${e.localizedMessage ?: "network error"}"
        }
    }

    fun addPoints(pointsDelta: Int) {
        val current = _currentUser.value ?: return
        val newPoints = (current.points + pointsDelta).coerceAtLeast(0)
        val updated = current.copy(points = newPoints)
        _currentUser.value = updated
        prefs.edit().putInt("user_points", newPoints).apply()

        // Sync points to Supabase profiles table in background if logged in
        val token = getAuthToken()
        if (!token.isNullOrBlank() && current.id.length > 20) {
            CoroutineScope(Dispatchers.IO).launch {
                try {
                    val baseUrl = courseRepository.getBaseUrl().trimEnd('/')
                    val url = "$baseUrl/rest/v1/profiles?id=eq.${current.id}"
                    val body = "{\"points\": $newPoints}"
                    val request = Request.Builder()
                        .url(url)
                        .patch(body.toRequestBody("application/json".toMediaType()))
                        .addHeader("apikey", BundledCourses.SUPABASE_ANON_KEY)
                        .addHeader("Authorization", "Bearer $token")
                        .build()
                    httpClient.newCall(request).execute()
                } catch (e: Exception) {
                    Log.w("AuthRepository", "Failed to sync points remotely: ${e.message}")
                }
            }
        }
    }
}
