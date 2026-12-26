package org.armorclub.studymate.data.repository

import android.content.Context
import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.armorclub.studymate.data.BundledCourses
import org.armorclub.studymate.data.model.PlanSectionMix
import org.armorclub.studymate.data.model.PrepCourseSummary
import org.armorclub.studymate.data.model.PrepDashboardSummary
import org.armorclub.studymate.data.model.PrepDigest
import org.armorclub.studymate.data.model.PrepExamAttempt
import org.armorclub.studymate.data.model.PrepExamPaper
import org.armorclub.studymate.data.model.PrepExamPaperSummary
import org.armorclub.studymate.data.model.PrepJobCircular
import org.armorclub.studymate.data.model.PrepLesson
import org.armorclub.studymate.data.model.PrepLessonMeta
import org.armorclub.studymate.data.model.PrepLessonProgressRow
import org.armorclub.studymate.data.model.PrepMcq
import org.armorclub.studymate.data.model.PrepMcqAttempt
import org.armorclub.studymate.data.model.PrepSubject
import org.armorclub.studymate.data.model.PrepSyllabusChapter
import org.armorclub.studymate.data.model.PrepVivaCard
import org.armorclub.studymate.data.model.PrepVivaCategory
import org.armorclub.studymate.data.model.PrepVivaProgress
import org.armorclub.studymate.data.model.PrepWrittenProgress
import org.armorclub.studymate.data.model.PrepWrittenQuestion
import org.armorclub.studymate.data.model.StudyPlan
import org.armorclub.studymate.data.model.StudyPlanDay
import org.armorclub.studymate.data.model.StudyPlanMemberRow
import org.armorclub.studymate.data.model.StudyPlanProgressRow
import org.armorclub.studymate.data.model.StudyPlanSittingProgressRow
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

class PrepRepository(
    private val context: Context,
    private val courseRepository: CourseRepository,
    private val authRepository: AuthRepository
) {
    private val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        encodeDefaults = true
        coerceInputValues = true
    }

    private val client = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .build()

    private val _dashboardSummary = MutableStateFlow<PrepDashboardSummary?>(null)
    val dashboardSummary: StateFlow<PrepDashboardSummary?> = _dashboardSummary.asStateFlow()

    private val _courseSummaries = MutableStateFlow<List<PrepCourseSummary>>(emptyList())
    val courseSummaries: StateFlow<List<PrepCourseSummary>> = _courseSummaries.asStateFlow()

    // Lightweight in-memory caches to keep screen switching fast
    private var cachedCourseSummaries: List<PrepCourseSummary>? = null
    private var cachedSubjects: List<PrepSubject>? = null
    private var cachedLessonsMeta: List<PrepLessonMeta>? = null
    private var cachedChapters: List<PrepSyllabusChapter>? = null
    private var cachedVivaCategories: List<PrepVivaCategory>? = null
    private var cachedVivaCards: List<PrepVivaCard>? = null
    private var cachedDigests: List<PrepDigest>? = null
    private var cachedCirculars: List<PrepJobCircular>? = null

    /**
     * Lessons, viva cards and digests depend on who is asking and their plan (free users get
     * the preview set). Drop those caches when the login or access level changes.
     */
    private var accessCacheKey: String? = null
    private fun dropAccessCachesIfChanged() {
        val key = "${authRepository.getAuthToken().orEmpty().hashCode()}:${AccessRepository.instance?.state?.value?.level ?: 0}"
        if (key != accessCacheKey) {
            cachedLessonsMeta = null
            cachedVivaCards = null
            cachedDigests = null
            cachedCirculars = null
            accessCacheKey = key
        }
    }

    private fun baseUrl(): String = courseRepository.getBaseUrl().trimEnd('/')

    private fun bearer(): String =
        authRepository.getAuthToken()?.takeIf { it.isNotBlank() } ?: BundledCourses.SUPABASE_ANON_KEY

    private fun userIdOrNull(): String? = authRepository.currentUser.value?.id?.takeIf { it.isNotBlank() }

    private fun encode(v: String): String = URLEncoder.encode(v, "UTF-8")

    fun resolveMediaUrl(pathOrUrl: String?): String {
        val raw = pathOrUrl?.trim().orEmpty()
        if (raw.isBlank()) return ""
        if (raw.startsWith("http://") || raw.startsWith("https://")) return raw
        val normalized = if (raw.startsWith("/")) raw else "/$raw"
        return "${baseUrl()}$normalized"
    }

    private fun getRequest(url: String, preferCount: Boolean = false): Pair<String, Int>? {
        val reqBuilder = Request.Builder()
            .url(url)
            .get()
            .addHeader("apikey", BundledCourses.SUPABASE_ANON_KEY)
            .addHeader("Authorization", "Bearer ${bearer()}")
        if (preferCount) reqBuilder.addHeader("Prefer", "count=exact")

        return try {
            client.newCall(reqBuilder.build()).execute().use { resp ->
                if (!resp.isSuccessful) {
                    Log.w("PrepRepository", "GET $url -> HTTP ${resp.code}")
                    if (resp.code == 401) authRepository.onUnauthorized()
                    return null
                }
                val body = resp.body?.string().orEmpty()
                val total = resp.header("Content-Range")
                    ?.substringAfter('/', "")
                    ?.toIntOrNull()
                    ?: -1
                body to total
            }
        } catch (e: Exception) {
            Log.w("PrepRepository", "GET error $url: ${e.message}")
            null
        }
    }

    private fun postRpc(fnName: String, body: JsonObject = buildJsonObject {}): String? {
        val url = "${baseUrl()}/rest/v1/rpc/$fnName"
        val req = Request.Builder()
            .url(url)
            .post(body.toString().toRequestBody("application/json".toMediaType()))
            .addHeader("Content-Type", "application/json")
            .addHeader("apikey", BundledCourses.SUPABASE_ANON_KEY)
            .addHeader("Authorization", "Bearer ${bearer()}")
            .build()
        return try {
            client.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) {
                    Log.w("PrepRepository", "RPC $fnName -> HTTP ${resp.code}")
                    if (resp.code == 401) authRepository.onUnauthorized()
                    null
                } else {
                    resp.body?.string()
                }
            }
        } catch (e: Exception) {
            Log.w("PrepRepository", "RPC error $fnName: ${e.message}")
            null
        }
    }

    private fun postUpsert(table: String, body: JsonObject, returnRep: Boolean = false): String? {
        val url = "${baseUrl()}/rest/v1/$table"
        val req = Request.Builder()
            .url(url)
            .post(body.toString().toRequestBody("application/json".toMediaType()))
            .addHeader("Content-Type", "application/json")
            .addHeader("apikey", BundledCourses.SUPABASE_ANON_KEY)
            .addHeader("Authorization", "Bearer ${bearer()}")
            .addHeader(
                "Prefer",
                if (returnRep) "resolution=merge-duplicates,return=representation" else "resolution=merge-duplicates,return=minimal"
            )
            .build()
        return try {
            client.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) {
                    Log.w("PrepRepository", "UPSERT $table -> HTTP ${resp.code}")
                    null
                } else {
                    resp.body?.string() ?: ""
                }
            }
        } catch (e: Exception) {
            Log.w("PrepRepository", "UPSERT error $table: ${e.message}")
            null
        }
    }

    private fun deleteRows(url: String): Boolean {
        val req = Request.Builder()
            .url(url)
            .delete()
            .addHeader("apikey", BundledCourses.SUPABASE_ANON_KEY)
            .addHeader("Authorization", "Bearer ${bearer()}")
            .build()
        return try {
            client.newCall(req).execute().use { it.isSuccessful }
        } catch (e: Exception) {
            Log.w("PrepRepository", "DELETE error $url: ${e.message}")
            false
        }
    }

    suspend fun refreshDashboardSummary(): PrepDashboardSummary? = withContext(Dispatchers.IO) {
        val raw = postRpc("prep_dashboard_summary") ?: return@withContext _dashboardSummary.value
        val parsed = runCatching { json.decodeFromString<PrepDashboardSummary>(raw) }.getOrNull()
        if (parsed != null) {
            _dashboardSummary.value = parsed
            if (parsed.courses.isNotEmpty()) {
                cachedCourseSummaries = parsed.courses
                _courseSummaries.value = parsed.courses
            }
        }
        parsed
    }

    suspend fun getCourseSummaries(forceRefresh: Boolean = false): List<PrepCourseSummary> = withContext(Dispatchers.IO) {
        if (!forceRefresh) cachedCourseSummaries?.let { return@withContext it }
        val url = "${baseUrl()}/rest/v1/prep_course_summaries?select=*&order=order_index.asc"
        val raw = getRequest(url)?.first ?: return@withContext cachedCourseSummaries.orEmpty()
        val list = runCatching { json.decodeFromString<List<PrepCourseSummary>>(raw) }.getOrDefault(emptyList())
        if (list.isNotEmpty()) {
            cachedCourseSummaries = list
            _courseSummaries.value = list
        }
        list
    }

    // -------------------------------------------------------
    // Study Library & Crash Course
    // -------------------------------------------------------
    suspend fun getSubjects(forceRefresh: Boolean = false): List<PrepSubject> = withContext(Dispatchers.IO) {
        if (!forceRefresh) cachedSubjects?.let { return@withContext it }
        val url = "${baseUrl()}/rest/v1/prep_subjects?select=*&order=order_index.asc"
        val raw = getRequest(url)?.first ?: return@withContext cachedSubjects.orEmpty()
        val list = runCatching { json.decodeFromString<List<PrepSubject>>(raw) }.getOrDefault(emptyList())
        if (list.isNotEmpty()) cachedSubjects = list
        list
    }

    suspend fun getLessonsMeta(forceRefresh: Boolean = false): List<PrepLessonMeta> = withContext(Dispatchers.IO) {
        dropAccessCachesIfChanged()
        if (!forceRefresh) cachedLessonsMeta?.let { return@withContext it }
        val url = "${baseUrl()}/rest/v1/prep_lessons?select=id,subject_id,course_key,title_en,title_bn,order_index,minutes,question_count,has_bn&order=order_index.asc&limit=1000"
        val raw = getRequest(url)?.first ?: return@withContext cachedLessonsMeta.orEmpty()
        val list = runCatching { json.decodeFromString<List<PrepLessonMeta>>(raw) }.getOrDefault(emptyList())
        if (list.isNotEmpty()) cachedLessonsMeta = list
        list
    }

    suspend fun getLesson(lessonId: String): PrepLesson? = withContext(Dispatchers.IO) {
        val url = "${baseUrl()}/rest/v1/prep_lessons?id=eq.${encode(lessonId)}&select=*&limit=1"
        val raw = getRequest(url)?.first ?: return@withContext null
        runCatching { json.decodeFromString<List<PrepLesson>>(raw).firstOrNull() }.getOrNull()
    }

    suspend fun getCompletedLessonIds(): Set<String> = withContext(Dispatchers.IO) {
        val uid = userIdOrNull() ?: return@withContext emptySet()
        val url = "${baseUrl()}/rest/v1/prep_lesson_progress?user_id=eq.${encode(uid)}&status=eq.completed&select=lesson_id&limit=1000"
        val raw = getRequest(url)?.first ?: return@withContext emptySet()
        runCatching { json.decodeFromString<List<PrepLessonProgressRow>>(raw).map { it.lessonId }.toSet() }
            .getOrDefault(emptySet())
    }

    suspend fun setLessonCompleted(lessonId: String, completed: Boolean, mode: String = "in-depth"): Boolean = withContext(Dispatchers.IO) {
        val uid = userIdOrNull() ?: return@withContext false
        if (completed) {
            val payload = buildJsonObject {
                put("user_id", uid)
                put("lesson_id", lessonId)
                put("status", "completed")
                put("last_mode", mode)
            }
            postUpsert("prep_lesson_progress", payload) != null
        } else {
            deleteRows("${baseUrl()}/rest/v1/prep_lesson_progress?user_id=eq.${encode(uid)}&lesson_id=eq.${encode(lessonId)}")
        }
    }

    suspend fun getSyllabusChapters(forceRefresh: Boolean = false): List<PrepSyllabusChapter> = withContext(Dispatchers.IO) {
        if (!forceRefresh) cachedChapters?.let { return@withContext it }
        val url = "${baseUrl()}/rest/v1/prep_syllabus_chapters?select=*&order=subject_name.asc,order_index.asc&limit=500"
        val raw = getRequest(url)?.first ?: return@withContext cachedChapters.orEmpty()
        val list = runCatching { json.decodeFromString<List<PrepSyllabusChapter>>(raw) }.getOrDefault(emptyList())
        if (list.isNotEmpty()) cachedChapters = list
        list
    }

    // -------------------------------------------------------
    // MCQ Bank & Quiz Engine
    // -------------------------------------------------------
    suspend fun getMcqSubjects(): List<String> {
        val chapters = getSyllabusChapters()
        return chapters.map { it.subjectName }.filter { it.isNotBlank() }.distinct().sorted()
    }

    suspend fun getMcqsPage(
        subject: String = "All",
        chapter: String = "All",
        origin: String = "all",
        onlyVerified: Boolean = false,
        search: String = "",
        page: Int = 0,
        pageSize: Int = 20
    ): Pair<List<PrepMcq>, Int> = withContext(Dispatchers.IO) {
        val offset = (page.coerceAtLeast(0)) * pageSize
        val builder = "${baseUrl()}/rest/v1/prep_mcqs".toHttpUrlOrNull()?.newBuilder()
            ?: return@withContext emptyList<PrepMcq>() to 0
        builder.addQueryParameter("select", "*")
        if (subject.isNotBlank() && subject != "All") builder.addQueryParameter("subject", "eq.$subject")
        if (chapter.isNotBlank() && chapter != "All") builder.addQueryParameter("chapter", "eq.$chapter")
        if (origin.isNotBlank() && origin != "all") builder.addQueryParameter("origin", "eq.$origin")
        if (onlyVerified) builder.addQueryParameter("has_verified_answer", "eq.true")
        val term = search.trim()
        if (term.length >= 2) {
            builder.addQueryParameter("or", "(question.ilike.*$term*,section.ilike.*$term*,chapter.ilike.*$term*)")
        }
        builder.addQueryParameter("order", "has_verified_answer.desc,id.asc")
        builder.addQueryParameter("limit", pageSize.toString())
        builder.addQueryParameter("offset", offset.toString())

        val res = getRequest(builder.build().toString(), preferCount = true) ?: return@withContext emptyList<PrepMcq>() to 0
        val items = runCatching { json.decodeFromString<List<PrepMcq>>(res.first) }.getOrDefault(emptyList())
        val total = if (res.second >= 0) res.second else items.size
        items to total
    }

    suspend fun getMcqAttempts(mcqIds: List<String>? = null): Map<String, PrepMcqAttempt> = withContext(Dispatchers.IO) {
        val uid = userIdOrNull() ?: return@withContext emptyMap()
        val builder = "${baseUrl()}/rest/v1/prep_mcq_attempts".toHttpUrlOrNull()?.newBuilder()
            ?: return@withContext emptyMap()
        builder.addQueryParameter("select", "*")
        builder.addQueryParameter("user_id", "eq.$uid")
        if (!mcqIds.isNullOrEmpty()) {
            val joined = mcqIds.take(120).joinToString(",")
            builder.addQueryParameter("mcq_id", "in.($joined)")
        } else {
            builder.addQueryParameter("order", "updated_at.desc")
            builder.addQueryParameter("limit", "400")
        }
        val raw = getRequest(builder.build().toString())?.first ?: return@withContext emptyMap()
        val list = runCatching { json.decodeFromString<List<PrepMcqAttempt>>(raw) }.getOrDefault(emptyList())
        list.associateBy { it.mcqId }
    }

    suspend fun getReviewMcqs(filter: String): Pair<List<PrepMcq>, Map<String, PrepMcqAttempt>> = withContext(Dispatchers.IO) {
        val uid = userIdOrNull() ?: return@withContext emptyList<PrepMcq>() to emptyMap()
        val flagCol = if (filter == "mistakes") "is_mistake" else "is_bookmarked"
        val attUrl = "${baseUrl()}/rest/v1/prep_mcq_attempts?user_id=eq.${encode(uid)}&$flagCol=eq.true&order=updated_at.desc&limit=100"
        val attRaw = getRequest(attUrl)?.first ?: return@withContext emptyList<PrepMcq>() to emptyMap()
        val rows = runCatching { json.decodeFromString<List<PrepMcqAttempt>>(attRaw) }.getOrDefault(emptyList())
        if (rows.isEmpty()) return@withContext emptyList<PrepMcq>() to emptyMap()

        val inIds = rows.joinToString(",") { it.mcqId }
        val mcqUrl = "${baseUrl()}/rest/v1/prep_mcqs?id=in.(${encode(inIds)})&select=*"
        val mcqRaw = getRequest(mcqUrl)?.first ?: return@withContext emptyList<PrepMcq>() to rows.associateBy { it.mcqId }
        val mcqs = runCatching { json.decodeFromString<List<PrepMcq>>(mcqRaw) }.getOrDefault(emptyList())
        mcqs to rows.associateBy { it.mcqId }
    }

    suspend fun recordMcqAttempt(
        mcqId: String,
        selectedOption: String?,
        isCorrect: Boolean?,
        prev: PrepMcqAttempt?
    ): PrepMcqAttempt? = withContext(Dispatchers.IO) {
        val uid = userIdOrNull() ?: return@withContext null
        val nextCount = (prev?.attemptsCount ?: 0) + 1
        val nextBookmarked = prev?.isBookmarked ?: false
        val payload = buildJsonObject {
            put("user_id", uid)
            put("mcq_id", mcqId)
            put("selected_option", selectedOption)
            if (isCorrect != null) put("is_correct", isCorrect)
            put("is_mistake", isCorrect == false)
            put("is_bookmarked", nextBookmarked)
            put("attempts_count", nextCount)
        }
        postUpsert("prep_mcq_attempts", payload) ?: return@withContext null
        PrepMcqAttempt(
            userId = uid,
            mcqId = mcqId,
            selectedOption = selectedOption,
            isCorrect = isCorrect,
            isMistake = isCorrect == false,
            isBookmarked = nextBookmarked,
            attemptsCount = nextCount
        )
    }

    suspend fun toggleMcqBookmark(mcqId: String, nextBookmarked: Boolean, prev: PrepMcqAttempt?): PrepMcqAttempt? =
        withContext(Dispatchers.IO) {
            val uid = userIdOrNull() ?: return@withContext null
            val payload = buildJsonObject {
                put("user_id", uid)
                put("mcq_id", mcqId)
                prev?.selectedOption?.let { put("selected_option", it) }
                prev?.isCorrect?.let { put("is_correct", it) }
                put("is_mistake", prev?.isMistake ?: false)
                put("is_bookmarked", nextBookmarked)
                put("attempts_count", prev?.attemptsCount ?: 0)
            }
            postUpsert("prep_mcq_attempts", payload) ?: return@withContext null
            PrepMcqAttempt(
                userId = uid,
                mcqId = mcqId,
                selectedOption = prev?.selectedOption,
                isCorrect = prev?.isCorrect,
                isMistake = prev?.isMistake ?: false,
                isBookmarked = nextBookmarked,
                attemptsCount = prev?.attemptsCount ?: 0
            )
        }

    suspend fun generateCustomQuiz(
        subject: String? = null,
        chapter: String? = null,
        origin: String? = null,
        onlyVerified: Boolean = true,
        limit: Int = 20
    ): List<PrepMcq> = withContext(Dispatchers.IO) {
        val body = buildJsonObject {
            if (!subject.isNullOrBlank() && subject != "All") put("p_subject", subject)
            if (!chapter.isNullOrBlank() && chapter != "All") put("p_chapter", chapter)
            if (!origin.isNullOrBlank() && origin != "all") put("p_origin", origin)
            put("p_only_verified", onlyVerified)
            put("p_limit", limit)
        }
        val raw = postRpc("prep_generate_quiz", body) ?: return@withContext emptyList()
        runCatching { json.decodeFromString<List<PrepMcq>>(raw) }.getOrDefault(emptyList())
    }

    // -------------------------------------------------------
    // Written Questions
    // -------------------------------------------------------
    suspend fun getWrittenPage(
        subject: String = "All",
        hasAnswerOnly: Boolean = false,
        search: String = "",
        page: Int = 0,
        pageSize: Int = 15
    ): Pair<List<PrepWrittenQuestion>, Int> = withContext(Dispatchers.IO) {
        val offset = (page.coerceAtLeast(0)) * pageSize
        val builder = "${baseUrl()}/rest/v1/prep_written_questions".toHttpUrlOrNull()?.newBuilder()
            ?: return@withContext emptyList<PrepWrittenQuestion>() to 0
        builder.addQueryParameter("select", "*")
        if (subject.isNotBlank() && subject != "All") builder.addQueryParameter("subject", "eq.$subject")
        if (hasAnswerOnly) builder.addQueryParameter("has_answer", "eq.true")
        val term = search.trim()
        if (term.length >= 2) {
            builder.addQueryParameter("or", "(question.ilike.*$term*,topic.ilike.*$term*,chapter.ilike.*$term*)")
        }
        builder.addQueryParameter("order", "has_answer.desc,id.asc")
        builder.addQueryParameter("limit", pageSize.toString())
        builder.addQueryParameter("offset", offset.toString())

        val res = getRequest(builder.build().toString(), preferCount = true) ?: return@withContext emptyList<PrepWrittenQuestion>() to 0
        val items = runCatching { json.decodeFromString<List<PrepWrittenQuestion>>(res.first) }.getOrDefault(emptyList())
        val total = if (res.second >= 0) res.second else items.size
        items to total
    }

    suspend fun getWrittenProgress(qIds: List<String>): Map<String, PrepWrittenProgress> = withContext(Dispatchers.IO) {
        val uid = userIdOrNull() ?: return@withContext emptyMap()
        if (qIds.isEmpty()) return@withContext emptyMap()
        val inIds = qIds.take(80).joinToString(",")
        val url = "${baseUrl()}/rest/v1/prep_written_progress?user_id=eq.${encode(uid)}&question_id=in.(${encode(inIds)})&select=*"
        val raw = getRequest(url)?.first ?: return@withContext emptyMap()
        runCatching { json.decodeFromString<List<PrepWrittenProgress>>(raw).associateBy { it.questionId } }
            .getOrDefault(emptyMap())
    }

    suspend fun saveWrittenProgress(questionId: String, isDone: Boolean, isBookmarked: Boolean, userNotes: String): Boolean =
        withContext(Dispatchers.IO) {
            val uid = userIdOrNull() ?: return@withContext false
            val payload = buildJsonObject {
                put("user_id", uid)
                put("question_id", questionId)
                put("is_done", isDone)
                put("is_bookmarked", isBookmarked)
                put("user_notes", userNotes)
            }
            postUpsert("prep_written_progress", payload) != null
        }

    // -------------------------------------------------------
    // Past Exam Papers & Live Mocks
    // -------------------------------------------------------
    suspend fun getExamPapers(
        sourceKind: String = "all",
        search: String = "",
        page: Int = 0,
        pageSize: Int = 24
    ): Pair<List<PrepExamPaperSummary>, Int> = withContext(Dispatchers.IO) {
        val offset = (page.coerceAtLeast(0)) * pageSize
        val builder = "${baseUrl()}/rest/v1/prep_exam_papers".toHttpUrlOrNull()?.newBuilder()
            ?: return@withContext emptyList<PrepExamPaperSummary>() to 0
        builder.addQueryParameter(
            "select",
            "paper_key,source_kind,title,organization,year,duration_minutes,max_marks,negative_mark,mcq_count,written_count,subjects"
        )
        if (sourceKind != "all" && sourceKind.isNotBlank()) builder.addQueryParameter("source_kind", "eq.$sourceKind")
        val term = search.trim()
        if (term.length >= 2) {
            builder.addQueryParameter("or", "(title.ilike.*$term*,organization.ilike.*$term*)")
        }
        builder.addQueryParameter("order", "year.desc.nullslast,mcq_count.desc")
        builder.addQueryParameter("limit", pageSize.toString())
        builder.addQueryParameter("offset", offset.toString())

        val res = getRequest(builder.build().toString(), preferCount = true) ?: return@withContext emptyList<PrepExamPaperSummary>() to 0
        val items = runCatching { json.decodeFromString<List<PrepExamPaperSummary>>(res.first) }
            .onFailure { e -> Log.w("PrepRepository", "decode prep_exam_papers failed: ${e.message}") }
            .getOrDefault(emptyList())
        val total = if (res.second >= 0) res.second else items.size
        items to total
    }

    suspend fun getExamPaper(paperKey: String): PrepExamPaper? = withContext(Dispatchers.IO) {
        val url = "${baseUrl()}/rest/v1/prep_exam_papers?paper_key=eq.${encode(paperKey)}&select=*&limit=1"
        val raw = getRequest(url)?.first ?: return@withContext null
        runCatching { json.decodeFromString<List<PrepExamPaper>>(raw).firstOrNull() }.getOrNull()
    }

    suspend fun saveExamAttempt(
        sourceKind: String,
        paperKey: String,
        title: String,
        totalQuestions: Int,
        answeredCount: Int,
        correctCount: Int,
        wrongCount: Int,
        score: Double,
        maxMarks: Double,
        durationSeconds: Int,
        answers: Map<String, String>
    ): PrepExamAttempt? = withContext(Dispatchers.IO) {
        val uid = userIdOrNull() ?: return@withContext null
        val payload = buildJsonObject {
            put("user_id", uid)
            put("source_kind", sourceKind)
            put("paper_key", paperKey)
            put("title", title)
            put("total_questions", totalQuestions)
            put("answered_count", answeredCount)
            put("correct_count", correctCount)
            put("wrong_count", wrongCount)
            put("score", score)
            put("max_marks", maxMarks)
            put("duration_seconds", durationSeconds)
            putJsonObject("answers") {
                for ((k, v) in answers) put(k, v)
            }
        }
        val url = "${baseUrl()}/rest/v1/prep_exam_attempts"
        val req = Request.Builder()
            .url(url)
            .post(payload.toString().toRequestBody("application/json".toMediaType()))
            .addHeader("Content-Type", "application/json")
            .addHeader("apikey", BundledCourses.SUPABASE_ANON_KEY)
            .addHeader("Authorization", "Bearer ${bearer()}")
            .addHeader("Prefer", "return=representation")
            .build()
        try {
            client.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@withContext null
                val raw = resp.body?.string().orEmpty()
                runCatching { json.decodeFromString<List<PrepExamAttempt>>(raw).firstOrNull() }.getOrNull()
            }
        } catch (_: Exception) {
            null
        }
    }

    suspend fun getMyExamAttempts(): List<PrepExamAttempt> = withContext(Dispatchers.IO) {
        val uid = userIdOrNull() ?: return@withContext emptyList()
        val url = "${baseUrl()}/rest/v1/prep_exam_attempts?user_id=eq.${encode(uid)}&select=id,source_kind,paper_key,title,total_questions,answered_count,correct_count,wrong_count,score,max_marks,duration_seconds,completed_at&order=completed_at.desc&limit=30"
        val raw = getRequest(url)?.first ?: return@withContext emptyList()
        runCatching { json.decodeFromString<List<PrepExamAttempt>>(raw) }.getOrDefault(emptyList())
    }

    // -------------------------------------------------------
    // Viva Flashcards
    // -------------------------------------------------------
    suspend fun getVivaCategories(forceRefresh: Boolean = false): List<PrepVivaCategory> = withContext(Dispatchers.IO) {
        if (!forceRefresh) cachedVivaCategories?.let { return@withContext it }
        val url = "${baseUrl()}/rest/v1/prep_viva_categories?select=*&order=order_index.asc"
        val raw = getRequest(url)?.first ?: return@withContext cachedVivaCategories.orEmpty()
        val list = runCatching { json.decodeFromString<List<PrepVivaCategory>>(raw) }.getOrDefault(emptyList())
        if (list.isNotEmpty()) cachedVivaCategories = list
        list
    }

    suspend fun getVivaCards(forceRefresh: Boolean = false): List<PrepVivaCard> = withContext(Dispatchers.IO) {
        dropAccessCachesIfChanged()
        if (!forceRefresh) cachedVivaCards?.let { return@withContext it }
        val url = "${baseUrl()}/rest/v1/prep_viva_cards?select=id,category_key,difficulty,posts,q_en,q_bn,a_en,a_bn,tip_en,tip_bn,followups,order_index&order=order_index.asc&limit=500"
        val raw = getRequest(url)?.first ?: return@withContext cachedVivaCards.orEmpty()
        val list = runCatching { json.decodeFromString<List<PrepVivaCard>>(raw) }.getOrDefault(emptyList())
        if (list.isNotEmpty()) cachedVivaCards = list
        list
    }

    suspend fun getVivaProgress(): Map<String, PrepVivaProgress> = withContext(Dispatchers.IO) {
        val uid = userIdOrNull() ?: return@withContext emptyMap()
        val url = "${baseUrl()}/rest/v1/prep_viva_progress?user_id=eq.${encode(uid)}&select=*&limit=500"
        val raw = getRequest(url)?.first ?: return@withContext emptyMap()
        runCatching { json.decodeFromString<List<PrepVivaProgress>>(raw).associateBy { it.cardId } }
            .getOrDefault(emptyMap())
    }

    suspend fun setVivaCardStatus(cardId: String, status: String, isBookmarked: Boolean): Boolean = withContext(Dispatchers.IO) {
        val uid = userIdOrNull() ?: return@withContext false
        val payload = buildJsonObject {
            put("user_id", uid)
            put("card_id", cardId)
            put("status", status)
            put("is_bookmarked", isBookmarked)
        }
        postUpsert("prep_viva_progress", payload) != null
    }

    // -------------------------------------------------------
    // Digests & Job Circulars
    // -------------------------------------------------------
    suspend fun getDigests(forceRefresh: Boolean = false): List<PrepDigest> = withContext(Dispatchers.IO) {
        dropAccessCachesIfChanged()
        if (!forceRefresh) cachedDigests?.let { return@withContext it }
        val url = "${baseUrl()}/rest/v1/prep_digests?select=*&order=digest_date.desc&limit=100"
        val raw = getRequest(url)?.first ?: return@withContext cachedDigests.orEmpty()
        val list = runCatching { json.decodeFromString<List<PrepDigest>>(raw) }.getOrDefault(emptyList())
        if (list.isNotEmpty()) cachedDigests = list
        list
    }

    suspend fun getCirculars(onlyOpen: Boolean = false, forceRefresh: Boolean = false): List<PrepJobCircular> =
        withContext(Dispatchers.IO) {
            dropAccessCachesIfChanged()
            val all = if (!forceRefresh && cachedCirculars != null) {
                cachedCirculars.orEmpty()
            } else {
                val url = "${baseUrl()}/rest/v1/prep_job_circulars?select=slug,title,org_name,org_full_name,org_sector,org_initials,grade,bucket,vacancies,is_open,status_title,status_tone,deadline_at,published_at,summary,facts,apply_info,timeline,pdf_files&order=is_open.desc,published_at.desc.nullslast&limit=200"
                val raw = getRequest(url)?.first ?: return@withContext cachedCirculars.orEmpty()
                val parsed = runCatching { json.decodeFromString<List<PrepJobCircular>>(raw) }.getOrDefault(emptyList())
                if (parsed.isNotEmpty()) cachedCirculars = parsed
                parsed
            }
            if (onlyOpen) all.filter { it.isOpen } else all
        }

    // -------------------------------------------------------
    // Study Plans (Official 21 Roadmaps + User Plans + Active Hub)
    // -------------------------------------------------------
    suspend fun getStudyPlansWithMemberships(): Pair<List<StudyPlan>, Map<String, StudyPlanMemberRow>> =
        withContext(Dispatchers.IO) {
            val plansUrl = "${baseUrl()}/rest/v1/study_plans?select=id,owner_id,title,description,visibility,is_official,share_code,metadata&order=is_official.desc,created_at.desc&limit=100"
            val plansRaw = getRequest(plansUrl)?.first ?: return@withContext emptyList<StudyPlan>() to emptyMap()
            val plans = runCatching { json.decodeFromString<List<StudyPlan>>(plansRaw) }
                .onFailure { e -> Log.w("PrepRepository", "decode study_plans failed: ${e.message}") }
                .getOrDefault(emptyList())

            val uid = userIdOrNull()
            val memMap = if (uid != null) {
                val memUrl = "${baseUrl()}/rest/v1/study_plan_members?user_id=eq.${encode(uid)}&select=plan_id,is_active,exam_stage,target_date,started_at&limit=100"
                val memRaw = getRequest(memUrl)?.first
                if (memRaw != null) {
                    runCatching { json.decodeFromString<List<StudyPlanMemberRow>>(memRaw).associateBy { it.planId } }
                        .getOrDefault(emptyMap())
                } else emptyMap()
            } else emptyMap()

            plans to memMap
        }

    suspend fun getStudyPlans(): Pair<List<StudyPlan>, Set<String>> {
        val (plans, mems) = getStudyPlansWithMemberships()
        return plans to mems.keys
    }

    suspend fun getStudyPlanDays(planId: String): Pair<List<StudyPlanDay>, Set<String>> = withContext(Dispatchers.IO) {
        val daysUrl = "${baseUrl()}/rest/v1/study_plan_days?plan_id=eq.${encode(planId)}&select=*&order=week.asc,day.asc&limit=1000"
        val daysRaw = getRequest(daysUrl)?.first ?: return@withContext emptyList<StudyPlanDay>() to emptySet()
        val fullDays = runCatching { json.decodeFromString<List<StudyPlanDay>>(daysRaw) }
            .onFailure { e -> Log.w("PrepRepository", "decode study_plan_days failed: ${e.message}") }
            .getOrDefault(emptyList())
        // Days above the user's plan level only come back from the outline; show them as locked.
        val outlineUrl = "${baseUrl()}/rest/v1/study_plan_day_outline?plan_id=eq.${encode(planId)}&locked=is.true&select=id,plan_id,week,day,phase,subject,module,hours,locked&limit=1000"
        val have = fullDays.map { it.id }.toSet()
        val lockedDays = getRequest(outlineUrl)?.first
            ?.let { raw -> runCatching { json.decodeFromString<List<StudyPlanDay>>(raw) }.getOrDefault(emptyList()) }
            .orEmpty()
            .filter { it.id !in have }
            .map { it.copy(locked = true) }
        val days = (fullDays + lockedDays).sortedWith(compareBy({ it.week }, { it.day }))

        val uid = userIdOrNull()
        val doneIds = if (uid != null) {
            val progUrl = "${baseUrl()}/rest/v1/study_plan_progress?user_id=eq.${encode(uid)}&select=day_id&limit=3000"
            val progRaw = getRequest(progUrl)?.first
            if (progRaw != null) {
                runCatching { json.decodeFromString<List<StudyPlanProgressRow>>(progRaw).map { it.dayId }.toSet() }
                    .getOrDefault(emptySet())
            } else emptySet()
        } else emptySet()

        days to doneIds
    }

    suspend fun getSittingProgressMap(dayIds: List<String>): Map<String, Set<Int>> = withContext(Dispatchers.IO) {
        val uid = userIdOrNull() ?: return@withContext emptyMap()
        if (dayIds.isEmpty()) return@withContext emptyMap()
        val out = mutableMapOf<String, MutableSet<Int>>()
        for (chunk in dayIds.chunked(120)) {
            val url = "${baseUrl()}/rest/v1/study_plan_sitting_progress?user_id=eq.${encode(uid)}&day_id=in.(${encode(chunk.joinToString(","))})&select=day_id,sitting_n"
            val raw = getRequest(url)?.first ?: continue
            val rows = runCatching { json.decodeFromString<List<StudyPlanSittingProgressRow>>(raw) }.getOrDefault(emptyList())
            for (r in rows) {
                out.getOrPut(r.dayId) { mutableSetOf() }.add(r.sittingN)
            }
        }
        out
    }

    suspend fun setActiveStudyPlan(planId: String, examStage: String? = null, targetDate: String? = null): Boolean =
        withContext(Dispatchers.IO) {
            val body = buildJsonObject {
                put("p_plan_id", planId)
                if (!examStage.isNullOrBlank()) put("p_exam_stage", examStage)
                if (!targetDate.isNullOrBlank()) put("p_target_date", targetDate)
            }
            postRpc("set_active_study_plan", body) != null
        }

    suspend fun updateStudyPlanStage(planId: String, examStage: String, targetDate: String? = null): Boolean =
        withContext(Dispatchers.IO) {
            val body = buildJsonObject {
                put("p_plan_id", planId)
                put("p_exam_stage", examStage)
                if (!targetDate.isNullOrBlank()) put("p_target_date", targetDate) else put("p_target_date", kotlinx.serialization.json.JsonNull)
            }
            postRpc("update_study_plan_stage", body) != null
        }

    suspend fun toggleStudyPlanSittingDone(dayId: String, sittingN: Int, done: Boolean): Boolean =
        withContext(Dispatchers.IO) {
            val uid = userIdOrNull() ?: return@withContext false
            if (done) {
                val payload = buildJsonObject {
                    put("user_id", uid)
                    put("day_id", dayId)
                    put("sitting_n", sittingN)
                }
                postUpsert("study_plan_sitting_progress", payload) != null
            } else {
                deleteRows("${baseUrl()}/rest/v1/study_plan_sitting_progress?user_id=eq.${encode(uid)}&day_id=eq.${encode(dayId)}&sitting_n=eq.$sittingN")
            }
        }

    suspend fun toggleFollowStudyPlan(planId: String, follow: Boolean): Boolean = withContext(Dispatchers.IO) {
        val uid = userIdOrNull() ?: return@withContext false
        if (follow) {
            setActiveStudyPlan(planId)
        } else {
            deleteRows("${baseUrl()}/rest/v1/study_plan_members?user_id=eq.${encode(uid)}&plan_id=eq.${encode(planId)}")
        }
    }

    suspend fun toggleStudyPlanDayDone(dayId: String, done: Boolean): Boolean = withContext(Dispatchers.IO) {
        val uid = userIdOrNull() ?: return@withContext false
        if (done) {
            val payload = buildJsonObject {
                put("user_id", uid)
                put("day_id", dayId)
            }
            postUpsert("study_plan_progress", payload) != null
        } else {
            deleteRows("${baseUrl()}/rest/v1/study_plan_progress?user_id=eq.${encode(uid)}&day_id=eq.${encode(dayId)}")
        }
    }

    suspend fun getMcqsSlice(
        chapter: String = "",
        subject: String = "",
        offset: Int = 0,
        limit: Int = 25,
        origin: String = "all"
    ): List<PrepMcq> = withContext(Dispatchers.IO) {
        val lim = limit.coerceIn(1, 60)
        fun fetch(useChapter: Boolean, off: Int, verifiedOnly: Boolean): Pair<List<PrepMcq>, Int> {
            val b = "${baseUrl()}/rest/v1/prep_mcqs".toHttpUrlOrNull()?.newBuilder() ?: return emptyList<PrepMcq>() to 0
            b.addQueryParameter("select", "*")
            if (useChapter && chapter.isNotBlank()) b.addQueryParameter("chapter", "eq.$chapter")
            else if (subject.isNotBlank() && subject != "All") b.addQueryParameter("subject", "eq.$subject")
            if (origin != "all") b.addQueryParameter("origin", "eq.$origin")
            if (verifiedOnly) {
                b.addQueryParameter("has_verified_answer", "eq.true")
                b.addQueryParameter("correct_option", "not.is.null")
            }
            b.addQueryParameter("order", "has_verified_answer.desc,id.asc")
            b.addQueryParameter("limit", lim.toString())
            b.addQueryParameter("offset", off.coerceAtLeast(0).toString())
            val res = getRequest(b.build().toString(), preferCount = true) ?: return emptyList<PrepMcq>() to 0
            val list = runCatching { json.decodeFromString<List<PrepMcq>>(res.first) }.getOrDefault(emptyList())
            val total = if (res.second >= 0) res.second else list.size
            return list to total
        }
        val hasChap = chapter.isNotBlank()
        if (hasChap) {
            val (_, vTotal) = fetch(true, 0, true)
            if (vTotal > 0) {
                val off = if (vTotal > lim) offset % vTotal else 0
                val (vList, _) = fetch(true, off, true)
                if (vList.isNotEmpty()) return@withContext vList
            }
        } else if (subject.isNotBlank() && subject != "All") {
            val (_, vTotal) = fetch(false, 0, true)
            if (vTotal > 0) {
                val off = if (vTotal > lim) offset % vTotal else 0
                val (vList, _) = fetch(false, off, true)
                if (vList.isNotEmpty()) return@withContext vList
            }
        }
        var (list, _) = fetch(hasChap, offset, false)
        if (list.isEmpty() && offset > 0) list = fetch(hasChap, 0, false).first
        if (list.isEmpty() && hasChap && subject.isNotBlank()) list = fetch(false, 0, false).first
        list
    }

    suspend fun getWrittenSlice(
        chapter: String = "",
        subject: String = "",
        offset: Int = 0,
        limit: Int = 5
    ): List<PrepWrittenQuestion> = withContext(Dispatchers.IO) {
        val lim = limit.coerceIn(1, 25)
        fun fetch(field: String, value: String, off: Int, requireContent: Boolean): List<PrepWrittenQuestion> {
            val b = "${baseUrl()}/rest/v1/prep_written_questions".toHttpUrlOrNull()?.newBuilder() ?: return emptyList()
            b.addQueryParameter("select", "*")
            b.addQueryParameter(field, "eq.$value")
            if (requireContent) b.addQueryParameter("or", "(body.neq.,model_answer.neq.)")
            b.addQueryParameter("order", "has_answer.desc,id.asc")
            b.addQueryParameter("limit", lim.toString())
            b.addQueryParameter("offset", off.coerceAtLeast(0).toString())
            val raw = getRequest(b.build().toString())?.first ?: return emptyList()
            return runCatching { json.decodeFromString<List<PrepWrittenQuestion>>(raw) }.getOrDefault(emptyList())
        }
        var list = if (chapter.isNotBlank()) fetch("chapter", chapter, offset, true) else emptyList()
        if (list.isEmpty() && chapter.isNotBlank() && offset > 0) list = fetch("chapter", chapter, 0, true)
        if (list.isEmpty() && chapter.isNotBlank()) list = fetch("chapter", chapter, offset, false)
        if (list.isEmpty() && chapter.isNotBlank() && offset > 0) list = fetch("chapter", chapter, 0, false)
        if (list.isEmpty() && subject.isNotBlank() && subject != "All") {
            list = fetch("subject", subject, offset, true)
            if (list.isEmpty() && offset > 0) list = fetch("subject", subject, 0, true)
            if (list.isEmpty()) list = fetch("subject", subject, 0, false)
        }
        list
    }

    suspend fun getLessonsByIdsOrChapter(lessonIds: List<String>, chapterName: String): List<PrepLessonMeta> =
        withContext(Dispatchers.IO) {
            val cols = "id,subject_id,course_key,title_en,title_bn,order_index,minutes,question_count,has_bn"
            if (lessonIds.isNotEmpty()) {
                val url = "${baseUrl()}/rest/v1/prep_lessons?id=in.(${encode(lessonIds.take(12).joinToString(","))})&select=$cols&order=order_index.asc"
                val raw = getRequest(url)?.first
                val list = raw?.let { runCatching { json.decodeFromString<List<PrepLessonMeta>>(it) }.getOrNull() }.orEmpty()
                if (list.isNotEmpty()) return@withContext list
            }
            if (chapterName.isNotBlank()) {
                val term = chapterName.substringBefore('&').trim()
                val url = "${baseUrl()}/rest/v1/prep_lessons?course_key=eq.learn&title_en=ilike.${encode("*$term*")}&select=$cols&order=order_index.asc&limit=6"
                val raw = getRequest(url)?.first
                val list = raw?.let { runCatching { json.decodeFromString<List<PrepLessonMeta>>(it) }.getOrNull() }.orEmpty()
                if (list.isNotEmpty()) return@withContext list
            }
            emptyList()
        }

    suspend fun generateWeightedMock(sectionMix: List<PlanSectionMix>, totalQuestions: Int = 50): List<PrepMcq> =
        withContext(Dispatchers.IO) {
            val total = totalQuestions.coerceIn(10, 100)
            val mix = sectionMix.ifEmpty { listOf(PlanSectionMix("All", 100.0)) }
            fun mapSubject(name: String): String {
                val l = name.lowercase()
                return when {
                    l.contains("math") -> "Mathematics"
                    l == "gk" || l.contains("general knowledge") -> "General Knowledge"
                    l.contains("bangla") -> "Bangla"
                    l.contains("english") || l.contains("writing") -> "English"
                    else -> "All"
                }
            }
            val seen = mutableSetOf<String>()
            val combined = mutableListOf<PrepMcq>()
            for (m in mix) {
                val cnt = ((m.pct / 100.0) * total).toInt().coerceAtLeast(2)
                for (q in generateCustomQuiz(subject = mapSubject(m.name), onlyVerified = true, limit = cnt)) {
                    if (seen.add(q.id)) combined += q
                }
            }
            if (combined.size < total) {
                for (q in generateCustomQuiz(subject = "All", onlyVerified = true, limit = total - combined.size + 10)) {
                    if (seen.add(q.id) && combined.size < total) combined += q
                }
            }
            combined.take(total)
        }

    suspend fun joinStudyPlanByCode(code: String): String? = withContext(Dispatchers.IO) {
        val cleaned = code.trim()
        if (cleaned.isEmpty()) return@withContext null
        val raw = postRpc("join_study_plan", buildJsonObject { put("p_code", cleaned) }) ?: return@withContext null
        raw.trim().trim('"').takeIf { it.isNotBlank() && it != "null" }
    }
}
