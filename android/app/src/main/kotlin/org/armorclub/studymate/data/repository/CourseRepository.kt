package org.armorclub.studymate.data.repository

import android.content.Context
import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import okhttp3.Request
import org.armorclub.studymate.BuildConfig
import org.armorclub.studymate.data.BundledCourses
import org.armorclub.studymate.data.model.Course
import org.armorclub.studymate.data.model.CourseLesson
import org.armorclub.studymate.data.model.CourseResource
import org.armorclub.studymate.data.model.LeaderboardEntry
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.TimeUnit

class CourseRepository(private val context: Context) {

    private val json = Json { ignoreUnknownKeys = true; isLenient = true }
    private val client = OkHttpClient.Builder()
        .connectTimeout(6, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .build()

    private var cachedCourses: List<Course>? = null
    private var cachedResources: List<CourseResource>? = null
    /** Login the caches were fetched with: lesson videos and files depend on who is asking. */
    private var cachedForToken: String? = null

    private fun authToken(): String? =
        context.getSharedPreferences("studymate_auth", Context.MODE_PRIVATE)
            .getString("access_token", null)?.takeIf { it.isNotBlank() }

    /** Sends the signed-in user's token so the server returns the lessons they can open. */
    private fun authed(builder: Request.Builder): Request.Builder {
        builder.addHeader("apikey", BundledCourses.SUPABASE_ANON_KEY)
        authToken()?.let { builder.addHeader("Authorization", "Bearer $it") }
        return builder
    }

    private fun dropCacheIfUserChanged() {
        val token = authToken()
        if (token != cachedForToken) {
            cachedCourses = null
            cachedResources = null
            cachedForToken = token
        }
    }

    private val lenientJson = Json { ignoreUnknownKeys = true; isLenient = true; coerceInputValues = true }

    /**
     * Full lesson rows (video, transcript, files) come back only for lessons the user can
     * open. The public outline adds the rest, without video fields, so every lesson is listed.
     */
    private fun withLessonOutline(courses: List<Course>): List<Course> {
        if (courses.isEmpty()) return courses
        return try {
            val ids = courses.joinToString(",") { it.id }
            val req = authed(Request.Builder().url("${getBaseUrl()}/rest/v1/course_lesson_outline?select=*&course_id=in.($ids)")).build()
            val outline: List<CourseLesson> = client.newCall(req).execute().use { r ->
                if (!r.isSuccessful) return courses
                lenientJson.decodeFromString(r.body?.string().orEmpty().ifBlank { "[]" })
            }
            val bySection = outline.groupBy { it.sectionId }
            courses.map { course ->
                course.copy(sections = course.sections.map { section ->
                    val have = section.lessons.mapTo(HashSet()) { it.id }
                    val missing = bySection[section.id].orEmpty().filter { it.id !in have }
                    if (missing.isEmpty()) section
                    else section.copy(lessons = (section.lessons + missing).sortedBy { it.orderIndex })
                })
            }
        } catch (e: Exception) {
            Log.w("CourseRepository", "Lesson outline fetch failed: ${e.message}")
            courses
        }
    }

    fun getBaseUrl(): String {
        val prefs = context.getSharedPreferences("studymate_prefs", Context.MODE_PRIVATE)
        val saved = prefs.getString("server_base_url", null)
        if (!BuildConfig.DEBUG) {
            // In release production builds, never allow fallback to local/debug development IPs
            if (saved.isNullOrBlank() || saved.contains("10.0.0.206") || saved.contains("localhost") || saved.contains("127.0.0.1")) {
                return BundledCourses.PRODUCTION_BASE_URL
            }
        }
        return saved ?: BundledCourses.DEFAULT_BASE_URL
    }

    fun setBaseUrl(url: String) {
        val prefs = context.getSharedPreferences("studymate_prefs", Context.MODE_PRIVATE)
        prefs.edit().putString("server_base_url", url.trimEnd('/')).apply()
        // Invalidate cache on URL change
        cachedCourses = null
        cachedResources = null
    }

    suspend fun getCourses(forceRefresh: Boolean = false): List<Course> = withContext(Dispatchers.IO) {
        dropCacheIfUserChanged()
        if (!forceRefresh && cachedCourses != null) {
            return@withContext cachedCourses!!
        }

        try {
            val url = "${getBaseUrl()}/rest/v1/courses?select=*,sections:course_sections(*,resources:course_resources(*),lessons:course_lessons(*,resources:course_resources(*))),resources:course_resources(*)"
            val request = authed(Request.Builder().url(url)).build()
            val response = client.newCall(request).execute()

            if (response.isSuccessful) {
                val body = response.body?.string()
                if (!body.isNullOrBlank()) {
                    val remoteCourses: List<Course> = json.decodeFromString(body)
                    if (remoteCourses.isNotEmpty()) {
                        // Sort sections and lessons by order index
                        val sorted = withLessonOutline(remoteCourses.map { course ->
                            course.copy(
                                sections = course.sections.sortedBy { it.orderIndex }.map { section ->
                                    section.copy(lessons = section.lessons.sortedBy { it.orderIndex })
                                }
                            )
                        })
                        cachedCourses = sorted
                        return@withContext sorted
                    }
                }
            }
        } catch (e: Exception) {
            Log.w("CourseRepository", "Failed to fetch remote courses, falling back to bundled: ${e.message}")
        }

        val fallback = BundledCourses.getBundledCourses(context)
        cachedCourses = fallback
        fallback
    }

    suspend fun getCourse(id: String): Course? = withContext(Dispatchers.IO) {
        val list = getCourses()
        list.firstOrNull { it.id == id || it.slug == id } ?: list.firstOrNull()
    }

    suspend fun getLesson(courseId: String, lessonId: String): CourseLesson? = withContext(Dispatchers.IO) {
        val course = getCourse(courseId) ?: return@withContext null
        for (section in course.sections) {
            val lesson = section.lessons.firstOrNull { it.id == lessonId }
            if (lesson != null) return@withContext lesson
        }
        course.sections.firstOrNull()?.lessons?.firstOrNull()
    }

    suspend fun getAllResources(forceRefresh: Boolean = false): List<CourseResource> = withContext(Dispatchers.IO) {
        dropCacheIfUserChanged()
        if (!forceRefresh && cachedResources != null) {
            return@withContext cachedResources!!
        }

        try {
            val url = "${getBaseUrl()}/rest/v1/course_resources?select=*&order=created_at.desc"
            val request = authed(Request.Builder().url(url)).build()
            val response = client.newCall(request).execute()

            if (response.isSuccessful) {
                val body = response.body?.string()
                if (!body.isNullOrBlank()) {
                    // An empty list is a real answer (no files this user can open), so keep it.
                    val remoteResources: List<CourseResource> = json.decodeFromString(body)
                    cachedResources = remoteResources
                    return@withContext remoteResources
                }
            }
        } catch (e: Exception) {
            Log.w("CourseRepository", "Failed to fetch remote resources, falling back to bundled: ${e.message}")
        }

        val fallback = BundledCourses.getBundledResources(context)
        cachedResources = fallback
        fallback
    }

    fun resolveResourceUrl(fileUrl: String): String {
        return BundledCourses.resolveVideoUrl(fileUrl, getBaseUrl()) ?: fileUrl
    }

    suspend fun downloadResourceFile(fileUrl: String, destinationFile: File): Boolean = withContext(Dispatchers.IO) {
        try {
            val fullUrl = resolveResourceUrl(fileUrl)
            val request = Request.Builder().url(fullUrl).build()
            val response = client.newCall(request).execute()
            if (response.isSuccessful) {
                response.body?.byteStream()?.use { input ->
                    FileOutputStream(destinationFile).use { output ->
                        input.copyTo(output)
                    }
                }
                return@withContext true
            }
        } catch (e: Exception) {
            Log.e("CourseRepository", "Failed to download resource from $fileUrl", e)
        }
        false
    }

    /** Top students by points. Only public profile columns are requested. */
    suspend fun getLeaderboard(limit: Int = 10): List<LeaderboardEntry> = withContext(Dispatchers.IO) {
        try {
            val url = "${getBaseUrl()}/rest/v1/profiles?select=id,full_name,points&order=points.desc&limit=$limit"
            client.newCall(Request.Builder().url(url).build()).execute().use { resp ->
                if (resp.isSuccessful) {
                    return@withContext json.decodeFromString<List<LeaderboardEntry>>(resp.body?.string().orEmpty())
                }
            }
        } catch (e: Exception) {
            Log.w("CourseRepository", "Leaderboard unavailable: ${e.message}")
        }
        emptyList()
    }
}
