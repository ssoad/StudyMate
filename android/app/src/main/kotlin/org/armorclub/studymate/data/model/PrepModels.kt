package org.armorclub.studymate.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class PrepCourseSummary(
    val key: String = "",
    val title: String = "",
    @SerialName("short_title") val shortTitle: String = "",
    @SerialName("hero_title") val heroTitle: String = "",
    val description: String = "",
    @SerialName("icon_name") val iconName: String = "flame",
    @SerialName("badge_tone") val badgeTone: String = "warning",
    @SerialName("is_crash") val isCrash: Boolean = true,
    @SerialName("show_in_nav") val showInNav: Boolean = true,
    @SerialName("is_active") val isActive: Boolean = true,
    @SerialName("order_index") val orderIndex: Int = 0,
    @SerialName("subject_count") val subjectCount: Int = 0,
    @SerialName("lesson_count") val lessonCount: Int = 0,
    @SerialName("linked_question_count") val linkedQuestionCount: Int = 0
)

@Serializable
data class PrepSubject(
    val id: String = "",
    @SerialName("course_key") val courseKey: String = "learn",
    val slug: String = "",
    @SerialName("title_en") val titleEn: String = "",
    @SerialName("title_bn") val titleBn: String = "",
    val description: String = "",
    @SerialName("bank_name") val bankName: String = "",
    @SerialName("order_index") val orderIndex: Int = 0,
    @SerialName("lesson_count") val lessonCount: Int = 0,
    @SerialName("mcq_count") val mcqCount: Int = 0,
    @SerialName("written_count") val writtenCount: Int = 0
)

@Serializable
data class PrepLessonMeta(
    val id: String = "",
    @SerialName("subject_id") val subjectId: String = "",
    @SerialName("course_key") val courseKey: String = "learn",
    @SerialName("title_en") val titleEn: String = "",
    @SerialName("title_bn") val titleBn: String = "",
    @SerialName("order_index") val orderIndex: Int = 0,
    val minutes: Int = 5,
    @SerialName("question_count") val questionCount: Int = 0,
    @SerialName("has_bn") val hasBn: Boolean = false
)

@Serializable
data class PrepLinkedChapter(
    val name: String? = null,
    val count: Int = 0,
    val mcq: Int = 0,
    val written: Int = 0,
    val papers: Int = 0
)

@Serializable
data class PrepLinkedPaper(
    val name: String? = null,
    val slug: String? = null,
    val year: Int? = null
)

@Serializable
data class PrepLinkedQuestion(
    val id: String = "",
    val kind: String? = null,
    val q: String = "",
    val opts: Map<String, String>? = null,
    val ans: String? = null,
    val explanation: String? = null,
    val paper: PrepLinkedPaper? = null
)

@Serializable
data class PrepLesson(
    val id: String = "",
    @SerialName("subject_id") val subjectId: String = "",
    @SerialName("course_key") val courseKey: String = "learn",
    @SerialName("title_en") val titleEn: String = "",
    @SerialName("title_bn") val titleBn: String = "",
    @SerialName("order_index") val orderIndex: Int = 0,
    val minutes: Int = 5,
    @SerialName("question_count") val questionCount: Int = 0,
    @SerialName("has_bn") val hasBn: Boolean = false,
    @SerialName("body_en") val bodyEn: String = "",
    @SerialName("body_bn") val bodyBn: String = "",
    @SerialName("short_en") val shortEn: String = "",
    @SerialName("short_bn") val shortBn: String = "",
    @SerialName("bullets_en") val bulletsEn: String = "",
    @SerialName("bullets_bn") val bulletsBn: String = "",
    @SerialName("linked_chapters") val linkedChapters: Map<String, PrepLinkedChapter> = emptyMap(),
    @SerialName("linked_questions") val linkedQuestions: List<PrepLinkedQuestion> = emptyList()
)

@Serializable
data class PrepSyllabusChapter(
    val id: String = "",
    @SerialName("subject_id") val subjectId: String = "",
    @SerialName("subject_name") val subjectName: String = "",
    @SerialName("subject_desc") val subjectDesc: String = "",
    @SerialName("chapter_name") val chapterName: String = "",
    @SerialName("order_index") val orderIndex: Int = 0,
    @SerialName("mcq_count") val mcqCount: Int = 0,
    @SerialName("written_count") val writtenCount: Int = 0
)

@Serializable
data class PrepMcq(
    val id: String = "",
    val subject: String = "",
    val chapter: String = "",
    @SerialName("chapter_id") val chapterId: String? = null,
    val section: String = "",
    val origin: String = "exam",
    val question: String = "",
    val options: Map<String, String> = emptyMap(),
    @SerialName("correct_option") val correctOption: String? = null,
    val explanation: String = "",
    val sources: List<String> = emptyList(),
    val pages: String? = null,
    @SerialName("has_verified_answer") val hasVerifiedAnswer: Boolean = false
)

@Serializable
data class PrepMcqAttempt(
    @SerialName("user_id") val userId: String = "",
    @SerialName("mcq_id") val mcqId: String = "",
    @SerialName("selected_option") val selectedOption: String? = null,
    @SerialName("is_correct") val isCorrect: Boolean? = null,
    @SerialName("is_mistake") val isMistake: Boolean = false,
    @SerialName("is_bookmarked") val isBookmarked: Boolean = false,
    @SerialName("attempts_count") val attemptsCount: Int = 0
)

@Serializable
data class PrepWrittenQuestion(
    val id: String = "",
    val subject: String = "",
    val chapter: String = "",
    val topic: String = "",
    val section: String = "",
    val origin: String = "",
    val question: String = "",
    val body: String = "",
    @SerialName("model_answer") val modelAnswer: String = "",
    @SerialName("has_answer") val hasAnswer: Boolean = false
)

@Serializable
data class PrepWrittenProgress(
    @SerialName("user_id") val userId: String = "",
    @SerialName("question_id") val questionId: String = "",
    @SerialName("is_done") val isDone: Boolean = false,
    @SerialName("is_bookmarked") val isBookmarked: Boolean = false,
    @SerialName("user_notes") val userNotes: String = ""
)

@Serializable
data class PrepExamPaperSummary(
    @SerialName("paper_key") val paperKey: String = "",
    @SerialName("source_kind") val sourceKind: String = "past_paper",
    val title: String = "",
    val organization: String = "",
    val year: Int? = null,
    @SerialName("duration_minutes") val durationMinutes: Int = 60,
    @SerialName("max_marks") val maxMarks: Double = 100.0,
    @SerialName("negative_mark") val negativeMark: Double = 0.25,
    @SerialName("mcq_count") val mcqCount: Int = 0,
    @SerialName("written_count") val writtenCount: Int = 0,
    val subjects: List<String> = emptyList()
)

@Serializable
data class PrepExamPaperMcq(
    val id: String = "",
    val q: String = "",
    val opts: Map<String, String> = emptyMap(),
    val ans: String? = null,
    val explanation: String? = null,
    val subject: String? = null
)

@Serializable
data class PrepExamPaperWritten(
    val id: String = "",
    val q: String = "",
    val subject: String? = null,
    val topic: String? = null
)

@Serializable
data class PrepExamPaper(
    @SerialName("paper_key") val paperKey: String = "",
    @SerialName("source_kind") val sourceKind: String = "past_paper",
    val title: String = "",
    val organization: String = "",
    val year: Int? = null,
    @SerialName("duration_minutes") val durationMinutes: Int = 60,
    @SerialName("max_marks") val maxMarks: Double = 100.0,
    @SerialName("negative_mark") val negativeMark: Double = 0.25,
    @SerialName("mcq_count") val mcqCount: Int = 0,
    @SerialName("written_count") val writtenCount: Int = 0,
    val subjects: List<String> = emptyList(),
    val mcqs: List<PrepExamPaperMcq> = emptyList(),
    val written: List<PrepExamPaperWritten> = emptyList()
)

@Serializable
data class PrepExamAttempt(
    val id: String = "",
    @SerialName("source_kind") val sourceKind: String = "custom_quiz",
    @SerialName("paper_key") val paperKey: String = "",
    val title: String = "",
    @SerialName("total_questions") val totalQuestions: Int = 0,
    @SerialName("answered_count") val answeredCount: Int = 0,
    @SerialName("correct_count") val correctCount: Int = 0,
    @SerialName("wrong_count") val wrongCount: Int = 0,
    val score: Double = 0.0,
    @SerialName("max_marks") val maxMarks: Double = 0.0,
    @SerialName("duration_seconds") val durationSeconds: Int = 0,
    @SerialName("completed_at") val completedAt: String = ""
)

@Serializable
data class PrepVivaCategory(
    val key: String = "",
    @SerialName("name_en") val nameEn: String = "",
    @SerialName("name_bn") val nameBn: String = "",
    @SerialName("total_count") val totalCount: Int = 0,
    @SerialName("order_index") val orderIndex: Int = 0
)

@Serializable
data class PrepVivaCard(
    val id: String = "",
    @SerialName("category_key") val categoryKey: String = "",
    val difficulty: String = "medium",
    val posts: List<String> = emptyList(),
    @SerialName("q_en") val qEn: String = "",
    @SerialName("q_bn") val qBn: String = "",
    @SerialName("a_en") val aEn: String = "",
    @SerialName("a_bn") val aBn: String = "",
    @SerialName("tip_en") val tipEn: String = "",
    @SerialName("tip_bn") val tipBn: String = "",
    val followups: List<String> = emptyList(),
    @SerialName("order_index") val orderIndex: Int = 0
)

@Serializable
data class PrepVivaProgress(
    @SerialName("user_id") val userId: String = "",
    @SerialName("card_id") val cardId: String = "",
    val status: String = "learning",
    @SerialName("is_bookmarked") val isBookmarked: Boolean = false
)

@Serializable
data class PrepDigest(
    @SerialName("digest_date") val digestDate: String = "",
    val title: String = "",
    val pages: Int = 0,
    @SerialName("file_size_label") val fileSizeLabel: String = "",
    @SerialName("pdf_url") val pdfUrl: String = "",
    @SerialName("cover_url") val coverUrl: String = ""
)

@Serializable
data class PrepCircularFact(
    val label: String = "",
    val value: String = ""
)

@Serializable
data class PrepCircularFile(
    val label: String = "",
    val url: String = "",
    val source: String = "",
    @SerialName("is_local") val isLocal: Boolean = false
)

@Serializable
data class PrepCircularApplyInfo(
    val where: String? = null,
    val url: String? = null,
    val fee: String? = null,
    val need: List<String> = emptyList()
)

@Serializable
data class PrepCircularTimeline(
    val kind: String = "",
    val title: String = "",
    val state: String = "",
    val start: String? = null,
    val end: String? = null,
    val note: String? = null
)

@Serializable
data class PrepJobCircular(
    val slug: String = "",
    val title: String = "",
    @SerialName("org_name") val orgName: String = "",
    @SerialName("org_full_name") val orgFullName: String = "",
    @SerialName("org_sector") val orgSector: String = "",
    @SerialName("org_initials") val orgInitials: String = "",
    val grade: String = "",
    val bucket: String = "",
    val vacancies: String = "",
    @SerialName("is_open") val isOpen: Boolean = false,
    @SerialName("status_title") val statusTitle: String = "",
    @SerialName("status_tone") val statusTone: String = "",
    @SerialName("deadline_at") val deadlineAt: String? = null,
    @SerialName("published_at") val publishedAt: String? = null,
    val summary: String = "",
    val facts: List<PrepCircularFact> = emptyList(),
    @SerialName("apply_info") val applyInfo: PrepCircularApplyInfo = PrepCircularApplyInfo(),
    val timeline: List<PrepCircularTimeline> = emptyList(),
    @SerialName("pdf_files") val pdfFiles: List<PrepCircularFile> = emptyList()
)

@Serializable
data class PrepDashboardOpenCircular(
    val slug: String = "",
    val title: String = "",
    @SerialName("org_name") val orgName: String = "",
    @SerialName("org_sector") val orgSector: String = "",
    @SerialName("org_initials") val orgInitials: String = "",
    @SerialName("status_title") val statusTitle: String = "",
    @SerialName("status_tone") val statusTone: String = "",
    @SerialName("deadline_at") val deadlineAt: String? = null
)

@Serializable
data class PrepDashboardSummary(
    val signedIn: Boolean = false,
    val lessonsTotal: Int = 0,
    val mcqsTotal: Int = 0,
    val verifiedMcqsTotal: Int = 0,
    val writtenTotal: Int = 0,
    val papersTotal: Int = 0,
    val pastPapersTotal: Int = 0,
    val liveMocksTotal: Int = 0,
    val vivaTotal: Int = 0,
    val digestsTotal: Int = 0,
    val circularsTotal: Int = 0,
    val openCircularsCount: Int = 0,
    val officialPlansCount: Int = 0,
    val courses: List<PrepCourseSummary> = emptyList(),
    val lessonsRead: Int = 0,
    val mcqSolved: Int = 0,
    val mcqCorrect: Int = 0,
    val mcqMistakes: Int = 0,
    val mcqBookmarked: Int = 0,
    val writtenDone: Int = 0,
    val vivaMastered: Int = 0,
    val examAttemptsCount: Int = 0,
    val latestDigests: List<PrepDigest> = emptyList(),
    val openCirculars: List<PrepDashboardOpenCircular> = emptyList(),
    val recentAttempts: List<PrepExamAttempt> = emptyList()
)

/** Unified Question item used by Android QuizRunnerScreen across custom drills, past papers, and live mocks. */
@Serializable
data class QuizQuestionItem(
    val id: String,
    val question: String,
    val options: Map<String, String> = emptyMap(),
    val correctOption: String? = null,
    val explanation: String = "",
    val subject: String = ""
)

@Serializable
data class PlanSectionMix(
    val name: String = "",
    val pct: Double = 0.0,
    val marks: Double? = null
)

@Serializable
data class PlanPhaseMeta(
    val phase: Int = 1,
    val key: String = "",
    @SerialName("title_en") val titleEn: String = "",
    @SerialName("title_bn") val titleBn: String = "",
    val days: Int = 0,
    val fromDay: Int = 1,
    val toDay: Int = 1
)

@Serializable
data class PlanMockMeta(
    val format: String = "",
    val minutes: Int = 60,
    val questions: Int = 60
)

@Serializable
data class PlanTotalsMeta(
    val mcq: Int = 0,
    val lessons: Int = 0,
    val questionBank: Int = 0
)

@Serializable
data class PlanMetadata(
    @SerialName("plan_key") val planKey: String = "",
    val lane: String = "",
    @SerialName("title_bn") val titleBn: String = "",
    val common: Boolean = false,
    @SerialName("total_days") val totalDays: Int = 0,
    @SerialName("hours_per_day") val hoursPerDay: Double = 8.0,
    @SerialName("sittings_per_day") val sittingsPerDay: Int = 8,
    @SerialName("sitting_minutes") val sittingMinutes: Int = 60,
    @SerialName("section_mix") val sectionMix: List<PlanSectionMix> = emptyList(),
    val mock: PlanMockMeta = PlanMockMeta(),
    val phases: List<PlanPhaseMeta> = emptyList(),
    val totals: PlanTotalsMeta = PlanTotalsMeta()
)

@Serializable
data class SittingLessonPart(
    @SerialName("lesson_id") val lessonId: String = "",
    val part: Int = 0,
    val parts: Int = 1,
    @SerialName("title_en") val titleEn: String = "",
    @SerialName("title_bn") val titleBn: String = "",
    val minutes: Int = 15
)

@Serializable
data class SittingTopicStats(
    @SerialName("subject_name") val subjectName: String = "",
    @SerialName("mcq_count") val mcqCount: Int = 0,
    @SerialName("written_count") val writtenCount: Int = 0,
    @SerialName("exam_mcq_count") val examMcqCount: Int = 0
)

@Serializable
data class PlanSitting(
    val n: Int = 1,
    val kind: String = "topic",
    val track: String? = null,
    val mode: String = "lesson",
    @SerialName("title_en") val titleEn: String = "",
    @SerialName("title_bn") val titleBn: String = "",
    @SerialName("chapter_name") val chapterName: String = "",
    @SerialName("subject_name") val subjectName: String = "",
    val minutes: Int = 60,
    @SerialName("mcq_count") val mcqCount: Int = 0,
    @SerialName("mcq_offset") val mcqOffset: Int = 0,
    @SerialName("written_count") val writtenCount: Int = 0,
    @SerialName("written_offset") val writtenOffset: Int = 0,
    @SerialName("review_count") val reviewCount: Int = 0,
    @SerialName("lesson_parts") val lessonParts: List<SittingLessonPart> = emptyList(),
    val mock: PlanMockMeta? = null,
    @SerialName("topic_stats") val topicStats: SittingTopicStats? = null
)

@Serializable
data class StudyPlan(
    val id: String = "",
    @SerialName("owner_id") val ownerId: String? = null,
    val title: String = "",
    val description: String = "",
    val visibility: String = "public",
    @SerialName("is_official") val isOfficial: Boolean = false,
    @SerialName("share_code") val shareCode: String = "",
    val metadata: PlanMetadata = PlanMetadata()
)

@Serializable
data class StudyPlanDay(
    val id: String = "",
    @SerialName("plan_id") val planId: String = "",
    val week: Int = 1,
    val day: Int = 1,
    val phase: String = "",
    val subject: String = "",
    val module: String = "",
    @SerialName("detailed_topics") val detailedTopics: String = "",
    val hours: Double = 2.0,
    @SerialName("mcq_target") val mcqTarget: Int = 0,
    @SerialName("written_target") val writtenTarget: Int = 0,
    @SerialName("pyq_target") val pyqTarget: Int = 0,
    @SerialName("practice_checklist") val practiceChecklist: String = "",
    @SerialName("daily_deliverable") val dailyDeliverable: String = "",
    val source: String = "",
    val sittings: List<PlanSitting> = emptyList(),
    @SerialName("exam_share") val examShare: Double = 0.0,
    /** Outline-only day the reader's plan level doesn't include (study_plan_day_outline). */
    val locked: Boolean = false
)

@Serializable
data class StudyPlanMemberRow(
    @SerialName("plan_id") val planId: String = "",
    @SerialName("is_active") val isActive: Boolean = false,
    @SerialName("exam_stage") val examStage: String = "preparing",
    @SerialName("target_date") val targetDate: String? = null,
    @SerialName("started_at") val startedAt: String? = null
)

@Serializable
data class StudyPlanProgressRow(
    @SerialName("day_id") val dayId: String = ""
)

@Serializable
data class StudyPlanSittingProgressRow(
    @SerialName("day_id") val dayId: String = "",
    @SerialName("sitting_n") val sittingN: Int = 1
)

@Serializable
data class PrepLessonProgressRow(
    @SerialName("lesson_id") val lessonId: String = ""
)
